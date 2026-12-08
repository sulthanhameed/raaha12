-- All customer data is private. Never ship a service_role key to the browser.
create table public.admin_users (user_id uuid primary key references auth.users on delete cascade);
alter table public.admin_users enable row level security;
create policy own_admin_membership on public.admin_users for select to authenticated using (user_id = auth.uid());
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create table public.categories (
 id text primary key check (id ~ '^[a-z0-9-]{1,80}$'), name text not null check(length(name) between 1 and 120),
 image text not null, note text not null default '', sort_order integer not null default 0
);
create table public.dishes (
 id text primary key check(id ~ '^[a-z0-9-]{1,80}$'), category_id text not null references public.categories,
 name text not null check(length(name) between 1 and 160), price numeric(10,2) not null check(price >= 0 and price <= 100000),
 dietary text not null check(dietary in ('veg','nonveg')), image text not null, portion text,
 menu_page integer not null default 1 check(menu_page > 0), available boolean not null default true, sort_order integer not null default 0
);
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null default '' check(length(name)<=100), phone text not null default '' check(length(phone)<=30)
);
create table public.carts (
 user_id uuid primary key references auth.users on delete cascade,
 items jsonb not null default '{}' check(jsonb_typeof(items)='object' and octet_length(items::text)<=20000)
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
 request_id uuid not null, total numeric(12,2) not null check(total>=0),
 status text not null default 'pending' check(status in ('pending','confirmed','preparing','ready','completed','cancelled')),
 created_at timestamptz not null default now(), unique(user_id,request_id)
);
create table public.order_items (
 order_id uuid not null references public.orders on delete cascade, dish_id text not null,
 name text not null, unit_price numeric(10,2) not null check(unit_price>=0), quantity integer not null check(quantity between 1 and 20),
 primary key(order_id,dish_id)
);
create table public.reservations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
 request_id uuid not null, name text not null check(length(name) between 1 and 100),
 phone text not null check(length(phone) between 6 and 30), guests text not null check(guests in ('1','2','3','4','5','6','7+')),
 visit_date date not null, visit_time time not null check(visit_time between '11:30' and '23:30'),
 message text not null default '' check(length(message)<=1000),
 status text not null default 'pending' check(status in ('pending','confirmed','cancelled','completed')),
 created_at timestamptz not null default now(), unique(user_id,request_id)
);
create index on public.orders(user_id,created_at desc);
create index on public.reservations(user_id,created_at desc);
create index on public.dishes(category_id);

alter table public.categories enable row level security;
alter table public.dishes enable row level security;
alter table public.profiles enable row level security;
alter table public.carts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reservations enable row level security;
create policy public_categories on public.categories for select to anon,authenticated using(true);
create policy available_dishes on public.dishes for select to anon,authenticated using(available);
create policy admin_dishes_read on public.dishes for select to authenticated using((select public.is_admin()));
create policy admin_categories on public.categories for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy admin_dishes on public.dishes for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy own_profile on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own_cart on public.carts for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own_orders on public.orders for select to authenticated using(user_id=auth.uid() or (select public.is_admin()));
create policy admin_order_status on public.orders for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy own_order_items on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.user_id=auth.uid() or (select public.is_admin()))));
create policy own_reservations on public.reservations for select to authenticated using(user_id=auth.uid() or (select public.is_admin()));
create policy admin_reservation_status on public.reservations for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));
-- Remove platform default grants, then grant only operations the application needs.
revoke all on public.admin_users,public.categories,public.dishes,public.profiles,public.carts,public.orders,public.order_items,public.reservations from anon,authenticated;
grant select on public.categories,public.dishes to anon,authenticated;
grant select on public.admin_users,public.profiles,public.carts,public.orders,public.order_items,public.reservations to authenticated;
grant insert,update,delete on public.categories,public.dishes,public.carts to authenticated;
grant insert,update on public.profiles to authenticated;
grant update(status) on public.orders,public.reservations to authenticated;

-- Atomic order placement. Prices and dish names are always read from the DB.
create function public.place_order(p_items jsonb,p_request_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); oid uuid; item jsonb; d public.dishes%rowtype; q integer; amount numeric := 0;
begin
 if uid is null then raise exception 'Sign in before placing an order'; end if;
 if p_request_id is null then raise exception 'Request ID required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select id into oid from public.orders where user_id=uid and request_id=p_request_id;
 if oid is not null then return oid; end if;
 if not exists(select 1 from public.profiles where id=uid and length(trim(name))>0 and length(trim(phone))>=6) then raise exception 'Save your name and phone in Account before placing an order'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Items must be an array'; end if;
 if jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Select 1 to 100 dishes'; end if;
 if (select count(*) from public.orders where user_id=uid and created_at>now()-interval '1 hour')>=20 then raise exception 'Too many orders. Please contact the restaurant.'; end if;
 if (select count(distinct x->>'dish_id') from jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items) then raise exception 'Duplicate dishes'; end if;
 insert into public.orders(user_id,request_id,total) values(uid,p_request_id,0) returning id into oid;
 for item in select * from jsonb_array_elements(p_items) loop
   if jsonb_typeof(item->'quantity') is distinct from 'number' or (item->>'quantity') !~ '^[0-9]{1,2}$' then raise exception 'Invalid quantity'; end if;
   q := (item->>'quantity')::integer;
   if q not between 1 and 20 then raise exception 'Quantity must be between 1 and 20'; end if;
   select * into d from public.dishes where id=item->>'dish_id' and available for share;
   if not found then raise exception 'A dish is unavailable. Refresh the menu.'; end if;
   insert into public.order_items(order_id,dish_id,name,unit_price,quantity) values(oid,d.id,d.name,d.price,q);
   amount := amount+d.price*q;
 end loop;
 update public.orders set total=amount where id=oid;
 return oid;
end; $$;
revoke all on function public.place_order(jsonb,uuid) from public;
grant execute on function public.place_order(jsonb,uuid) to authenticated;

create function public.reserve_table(p_name text,p_phone text,p_guests text,p_date date,p_time time,p_message text,p_request_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); rid uuid;
begin
 if uid is null then raise exception 'Sign in before requesting a table'; end if;
 if p_request_id is null then raise exception 'Request ID required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select id into rid from public.reservations where user_id=uid and request_id=p_request_id;
 if rid is not null then return rid; end if;
 if (p_date+p_time) at time zone 'Asia/Kolkata' <= now() or p_date > (now() at time zone 'Asia/Kolkata')::date+180 then raise exception 'Choose a future time within 180 days'; end if;
 if (select count(*) from public.reservations where user_id=uid and created_at>now()-interval '1 day')>=10 then raise exception 'Too many table requests. Please call the restaurant.'; end if;
 insert into public.reservations(user_id,request_id,name,phone,guests,visit_date,visit_time,message)
 values(uid,p_request_id,trim(p_name),trim(p_phone),p_guests,p_date,p_time,coalesce(p_message,'')) returning id into rid;
 return rid;
end; $$;
revoke all on function public.reserve_table(text,text,text,date,time,text,uuid) from public;
grant execute on function public.reserve_table(text,text,text,date,time,text,uuid) to authenticated;

-- Optional menu image storage: public reads, admin-only uploads/changes.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('menu-images','menu-images',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy menu_image_read on storage.objects for select to anon,authenticated using(bucket_id='menu-images');
create policy menu_image_admin on storage.objects for all to authenticated using(bucket_id='menu-images' and (select public.is_admin())) with check(bucket_id='menu-images' and (select public.is_admin()));
create policy admin_profile_read on public.profiles for select to authenticated using((select public.is_admin()));
