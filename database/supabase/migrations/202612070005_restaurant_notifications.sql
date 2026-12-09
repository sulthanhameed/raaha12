-- Reuse the private durable queue; no customer can enqueue arbitrary email.
alter table public.email_outbox alter column order_id drop not null;
alter table public.email_outbox add column reservation_id uuid references public.reservations on delete cascade;
alter table public.email_outbox add column user_id uuid references auth.users on delete cascade;
alter table public.email_outbox add constraint notification_target check (
 (event in ('order_created','payment_captured') and order_id is not null and reservation_id is null and user_id is null)
 or (event='reservation_created' and reservation_id is not null and order_id is null and user_id is null)
 or (event in ('customer_registered','customer_verified') and user_id is not null and order_id is null and reservation_id is null)
);
create unique index email_reservation_event on public.email_outbox(reservation_id,event) where reservation_id is not null;
create unique index email_customer_event on public.email_outbox(user_id,event) where user_id is not null;
create function public.queue_restaurant_notification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='orders' then
  insert into public.email_outbox(order_id,event) values(new.id,'order_created') on conflict do nothing;
 elsif tg_table_name='reservations' then
  insert into public.email_outbox(reservation_id,event) values(new.id,'reservation_created') on conflict do nothing;
 elsif tg_table_name='users' then
  if tg_op='INSERT' then
   insert into public.email_outbox(user_id,event) values(new.id,'customer_registered') on conflict do nothing;
   if new.email_confirmed_at is not null then
    insert into public.email_outbox(user_id,event) values(new.id,'customer_verified') on conflict do nothing;
   end if;
  elsif old.email_confirmed_at is null and new.email_confirmed_at is not null then
   insert into public.email_outbox(user_id,event) values(new.id,'customer_verified') on conflict do nothing;
  end if;
 end if;
 return new;
end; $$;
revoke all on function public.queue_restaurant_notification() from public,anon,authenticated;
create trigger notify_restaurant_order after insert on public.orders for each row execute function public.queue_restaurant_notification();
create trigger notify_restaurant_reservation after insert on public.reservations for each row execute function public.queue_restaurant_notification();
create trigger notify_restaurant_customer after insert or update of email_confirmed_at on auth.users for each row execute function public.queue_restaurant_notification();
-- No historical event backfill: applying this migration does not email old customers.
