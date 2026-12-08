-- Upgrade existing projects without reapplying the previous migrations.
-- Identity email is now synchronized by trusted Auth triggers, not an API server.
create function public.sync_customer_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.email is not null then
  insert into public.customer_emails(user_id,email,last_seen) values(new.id,new.email,now())
  on conflict(user_id) do update set email=excluded.email,last_seen=excluded.last_seen;
 else
  delete from public.customer_emails where user_id=new.id;
 end if;
 return new;
end; $$;
revoke all on function public.sync_customer_identity() from public,anon,authenticated;
create trigger sync_restaurant_identity after insert or update of email on auth.users
for each row execute function public.sync_customer_identity();
insert into public.customer_emails(user_id,email) select id,email from auth.users where email is not null
on conflict(user_id) do update set email=excluded.email;

-- Staff can inspect reconciliation and notification status directly via RLS.
grant select on public.customer_emails,public.payments,public.email_outbox to authenticated;
create policy admin_identity_read on public.customer_emails for select to authenticated using((select public.is_admin()));
create policy admin_payment_read on public.payments for select to authenticated using((select public.is_admin()));
create policy admin_email_read on public.email_outbox for select to authenticated using((select public.is_admin()));

-- Shared, durable per-user payment limits across serverless function instances.
create table public.payment_request_limits (
 user_id uuid primary key references auth.users on delete cascade,
 window_start timestamptz not null default now(), requests integer not null default 0
);
alter table public.payment_request_limits enable row level security;
revoke all on public.payment_request_limits from anon,authenticated;
grant all on public.payment_request_limits to service_role;
create function public.consume_payment_request(p_user_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into public.payment_request_limits(user_id,requests) values(p_user_id,1)
 on conflict(user_id) do update set
 requests=case when public.payment_request_limits.window_start<now()-interval '1 minute' then 1 else public.payment_request_limits.requests+1 end,
 window_start=case when public.payment_request_limits.window_start<now()-interval '1 minute' then now() else public.payment_request_limits.window_start end
 returning requests into n;
 return n<=15;
end; $$;
revoke all on function public.consume_payment_request(uuid) from public,anon,authenticated;
grant execute on function public.consume_payment_request(uuid) to service_role;

-- Carts are now written directly by authenticated clients; validate their shape
-- at the database boundary rather than relying on a removed API validator.
create function public.valid_cart_items(p_items jsonb) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p_items) is distinct from 'object' then false else
 (select count(*)<=100 and coalesce(bool_and(key ~ '^[a-z0-9-]{1,80}$' and jsonb_typeof(value)='number' and value::text ~ '^([0-9]|1[0-9]|20)$'),true)
 from jsonb_each(p_items)) end;
$$;
revoke all on function public.valid_cart_items(jsonb) from public;
grant execute on function public.valid_cart_items(jsonb) to authenticated,service_role;
-- Only malformed legacy cart contents are cleared; orders are never rewritten.
update public.carts set items='{}' where not public.valid_cart_items(items);
alter table public.carts add constraint valid_saved_cart check(public.valid_cart_items(items));

-- Keep each scheduled invocation within the Edge Function time budget.
create or replace function public.claim_order_emails() returns setof public.email_outbox
language sql security definer set search_path='' as $$
 update public.email_outbox set state='sending',locked_at=now(),attempts=attempts+1
 where id in (
  select id from public.email_outbox
  where attempts<10 and next_attempt<=now() and (state='pending' or (state='sending' and locked_at<now()-interval '5 minutes'))
  order by next_attempt for update skip locked limit 3
 ) returning *;
$$;
