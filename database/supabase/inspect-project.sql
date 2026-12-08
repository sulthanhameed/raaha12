-- Read-only inventory. This does not create tables or select customer records.
with expected(name) as (values
 ('categories'),('dishes'),('profiles'),('carts'),('orders'),('order_items'),
 ('reservations'),('admin_users'),('customer_emails'),('payments'),
 ('email_outbox'),('payment_request_limits')
)
select name, to_regclass(format('public.%I',name)) is not null as table_exists
from expected order by name;

select tablename,policyname,cmd,roles
from pg_policies
where schemaname='public' and tablename in (
 'categories','dishes','profiles','carts','orders','order_items','reservations',
 'admin_users','customer_emails','payments','email_outbox','payment_request_limits'
) order by tablename,policyname;

select p.proname as function_name, pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in (
 'is_admin','place_order','reserve_table','record_captured_payment',
 'claim_order_emails','consume_payment_request','sync_customer_identity','valid_cart_items'
) order by p.proname;
