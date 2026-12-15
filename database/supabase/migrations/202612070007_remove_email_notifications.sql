-- Remove automatic restaurant email notifications without deleting business data.
-- Historical queue records and customer identity emails remain private under RLS.
drop trigger if exists notify_restaurant_order on public.orders;
drop trigger if exists notify_restaurant_reservation on public.reservations;
drop trigger if exists notify_restaurant_customer on auth.users;
drop trigger if exists notify_customer_message on public.customer_messages;
drop function if exists public.queue_restaurant_notification();
drop function if exists public.queue_customer_message_email();
drop function if exists public.claim_order_emails();

create or replace function public.record_captured_payment(p_razorpay_order_id text,p_payment_id text,p_amount bigint,p_currency text) returns uuid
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
 return p.order_id;
end; $$;
revoke all on function public.record_captured_payment(text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.record_captured_payment(text,text,bigint,text) to service_role;
