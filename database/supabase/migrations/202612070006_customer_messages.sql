create table public.customer_messages (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users on delete cascade,
 sender_id uuid not null references auth.users,
 sender_role text not null check(sender_role in ('customer','staff')),
 body text not null check(length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index customer_messages_thread on public.customer_messages(customer_id,created_at desc);
alter table public.customer_messages enable row level security;
revoke all on public.customer_messages from anon,authenticated;
grant select on public.customer_messages to authenticated;
grant all on public.customer_messages to service_role;
create policy own_message_read on public.customer_messages for select to authenticated
 using(customer_id=auth.uid() or (select public.is_admin()));
create function public.send_customer_message(p_customer_id uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); staff boolean; mid uuid;
begin
 if uid is null then raise exception 'Sign in to send a message'; end if;
 staff:=public.is_admin();
 if p_customer_id is null or (not staff and p_customer_id<>uid) then raise exception 'Conversation access denied'; end if;
 if p_body is null or length(trim(p_body)) not between 1 and 2000 then raise exception 'Message must be 1 to 2000 characters'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1));
 if (select count(*) from public.customer_messages where sender_id=uid and created_at>now()-interval '1 hour')>=30 then raise exception 'Message limit reached. Please call the restaurant for urgent help.'; end if;
 if staff and not exists(select 1 from public.customer_messages where customer_id=p_customer_id) then raise exception 'Customer must start the conversation'; end if;
 insert into public.customer_messages(customer_id,sender_id,sender_role,body)
 values(p_customer_id,uid,case when staff then 'staff' else 'customer' end,trim(p_body)) returning id into mid;
 return mid;
end; $$;
revoke all on function public.send_customer_message(uuid,text) from public,anon;
grant execute on function public.send_customer_message(uuid,text) to authenticated;

alter table public.email_outbox add column message_id uuid references public.customer_messages on delete cascade;
alter table public.email_outbox drop constraint notification_target;
alter table public.email_outbox add constraint notification_target check (
 (event in ('order_created','payment_captured') and order_id is not null and reservation_id is null and user_id is null and message_id is null)
 or (event='reservation_created' and reservation_id is not null and order_id is null and user_id is null and message_id is null)
 or (event in ('customer_registered','customer_verified') and user_id is not null and order_id is null and reservation_id is null and message_id is null)
 or (event='customer_message' and message_id is not null and order_id is null and reservation_id is null and user_id is null)
);
create unique index email_message_event on public.email_outbox(message_id,event) where message_id is not null;
create function public.queue_customer_message_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.sender_role='customer' then
  insert into public.email_outbox(message_id,event) values(new.id,'customer_message') on conflict do nothing;
 end if;
 return new;
end; $$;
revoke all on function public.queue_customer_message_email() from public,anon,authenticated;
create trigger notify_customer_message after insert on public.customer_messages for each row execute function public.queue_customer_message_email();
