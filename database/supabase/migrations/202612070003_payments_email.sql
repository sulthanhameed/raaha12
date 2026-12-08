-- Express-only payment writes. No payment secret or SMTP setting is stored here.
alter table public.orders add column payment_status text not null default 'unpaid' check(payment_status in ('unpaid','paid','refunded'));
create table public.customer_emails (
 user_id uuid primary key references auth.users on delete cascade,
 email text not null check(length(email)<=320), last_seen timestamptz not null default now()
);
create table public.payments (
 order_id uuid primary key references public.orders,
 razorpay_order_id text unique, razorpay_payment_id text unique,
 amount_paise bigint not null check(amount_paise>0), currency text not null default 'INR' check(currency='INR'),
 state text not null default 'creating' check(state in ('creating','created','paid','requires_review')),
 created_at timestamptz not null default now()
);
create table public.email_outbox (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders,
 event text not null default 'payment_captured', state text not null default 'pending' check(state in ('pending','sending','sent')),
 attempts integer not null default 0, next_attempt timestamptz not null default now(),
 locked_at timestamptz, sent_at timestamptz, last_error text,
 unique(order_id,event)
);
alter table public.customer_emails enable row level security;
alter table public.payments enable row level security;
alter table public.email_outbox enable row level security;
revoke all on public.customer_emails,public.payments,public.email_outbox from anon,authenticated;
grant all on public.customer_emails,public.payments,public.email_outbox to service_role;
grant select on public.orders,public.order_items,public.profiles to service_role;
-- These service-only functions may be called only after Express has verified Razorpay.
create function public.record_captured_payment(p_razorpay_order_id text,p_payment_id text,p_amount bigint,p_currency text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.payments%rowtype;
begin
 select * into p from public.payments where razorpay_order_id=p_razorpay_order_id for update;
 if not found then raise exception 'Unknown payment order'; end if;
 if p.amount_paise<>p_amount or p.currency<>p_currency then raise exception 'Payment amount/currency mismatch'; end if;
 if p.state='paid' and p.razorpay_payment_id<>p_payment_id then raise exception 'Different payment already recorded'; end if;
 if not exists(select 1 from public.orders where id=p.order_id and round(total*100)::bigint=p_amount) then raise exception 'Order total mismatch'; end if;
 update public.payments set state='paid',razorpay_payment_id=p_payment_id where order_id=p.order_id;
 update public.orders set payment_status='paid' where id=p.order_id;
 insert into public.email_outbox(order_id) values(p.order_id) on conflict(order_id,event) do nothing;
 return p.order_id;
end; $$;
revoke all on function public.record_captured_payment(text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.record_captured_payment(text,text,bigint,text) to service_role;

create function public.claim_order_emails() returns setof public.email_outbox
language sql security definer set search_path='' as $$
 update public.email_outbox set state='sending',locked_at=now(),attempts=attempts+1
 where id in (
  select id from public.email_outbox
  where attempts<10 and next_attempt<=now() and (state='pending' or (state='sending' and locked_at<now()-interval '5 minutes'))
  order by next_attempt for update skip locked limit 10
 ) returning *;
$$;
revoke all on function public.claim_order_emails() from public,anon,authenticated;
grant execute on function public.claim_order_emails() to service_role;
