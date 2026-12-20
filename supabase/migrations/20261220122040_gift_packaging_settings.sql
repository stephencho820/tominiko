create table if not exists public.gift_packaging_settings (
 id boolean primary key default true check (id),
 regular_fee integer not null default 1500 check (regular_fee between 0 and 100000),
 season_enabled boolean not null default true,
 season_name text not null default '크리스마스 선물' check (char_length(trim(season_name)) between 1 and 80),
 season_fee integer not null default 0 check (season_fee between 0 and 100000),
 starts_on date not null,
 shipping_until date not null,
 local_delivery_until date not null,
 pickup_until date not null,
 check (shipping_until >= starts_on and local_delivery_until >= starts_on and pickup_until >= starts_on)
);
alter table public.gift_packaging_settings enable row level security;
revoke all on table public.gift_packaging_settings from public, anon, authenticated;
grant select, insert, update on table public.gift_packaging_settings to service_role;
insert into public.gift_packaging_settings (id,starts_on,shipping_until,local_delivery_until,pickup_until)
values (true,'2026-12-20','2026-12-22','2026-12-24','2026-12-24') on conflict (id) do nothing;
alter table public.orders add column if not exists gift_purpose text check (gift_purpose in ('personal','gift','season'));
alter table public.orders add column if not exists gift_label text;
alter table public.orders add column if not exists gift_packaging_fee integer not null default 0 check (gift_packaging_fee >= 0);
create or replace function public.create_pending_order_with_gift(
 p_client_reference uuid,p_guest_token_hash text,p_customer_name text,p_email text,p_phone text,p_delivery_method text,
 p_zonecode text,p_road_address text,p_jibun_address text,p_detail_address text,p_building_name text,p_bname text,
 p_memo_type text,p_memo_text text,p_items jsonb,p_gift_purpose text,p_expected_gift_fee integer
) returns table(order_id uuid,order_number text,total integer,order_name text,token_matches boolean)
language plpgsql set search_path = public as $$
declare
 s public.gift_packaging_settings%rowtype;
 existing public.orders%rowtype;
 created record;
 fee integer := 0;
 label text;
 today date := (now() at time zone 'Asia/Seoul')::date;
 cutoff date;
begin
 perform pg_advisory_xact_lock(20261006,710);
 if p_gift_purpose is null or p_gift_purpose not in ('personal','gift','season') then raise exception 'gift_invalid'; end if;
 if p_expected_gift_fee is null or p_expected_gift_fee < 0 then raise exception 'gift_invalid'; end if;
 select * into existing from public.orders o where o.client_reference=p_client_reference;
 if found then
   if existing.guest_access_token_hash is distinct from p_guest_token_hash then
     return query select existing.id,existing.order_number,existing.total,''::text,false;
     return;
   end if;
   if coalesce(existing.gift_purpose,'personal') <> p_gift_purpose or existing.gift_packaging_fee <> p_expected_gift_fee or existing.delivery_method <> p_delivery_method then raise exception 'gift_changed'; end if;
   return query select existing.id,existing.order_number,existing.total,(select oi.product_name from order_items oi where oi.order_id=existing.id limit 1),true;
   return;
 end if;
 if p_gift_purpose <> 'personal' then
   select * into s from public.gift_packaging_settings where id=true;
   if not found then raise exception 'gift_unavailable'; end if;
   if p_gift_purpose='gift' then fee:=s.regular_fee; label:='선물용';
   else
     cutoff:=case p_delivery_method when 'shipping' then s.shipping_until when 'local_delivery' then s.local_delivery_until when 'pickup' then s.pickup_until end;
     if not s.season_enabled or cutoff is null or today<s.starts_on or today>cutoff then raise exception 'gift_unavailable'; end if;
     fee:=s.season_fee; label:=s.season_name;
   end if;
 end if;
 if fee<>p_expected_gift_fee then raise exception 'gift_changed'; end if;
 select * into created from public.create_pending_order(p_client_reference,p_guest_token_hash,p_customer_name,p_email,p_phone,p_delivery_method,p_zonecode,p_road_address,p_jibun_address,p_detail_address,p_building_name,p_bname,p_memo_type,p_memo_text,p_items);
 update public.orders o set gift_purpose=p_gift_purpose,gift_label=label,gift_packaging_fee=fee,total=o.total+fee,final_amount=coalesce(o.final_amount,o.total)+fee where o.id=created.order_id;
 return query select created.order_id,created.order_number,created.total+fee,created.order_name,created.token_matches;
end;
$$;
revoke all on function public.create_pending_order_with_gift(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.create_pending_order_with_gift(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,text,integer) to service_role;
