alter table public.orders add column if not exists gift_box_count integer check (gift_box_count between 0 and 400);
alter table public.orders add column if not exists gift_packaging_note text check (char_length(gift_packaging_note)<=500);
update public.orders set gift_box_count=case when gift_purpose='personal' then 0 else 1 end where gift_purpose in ('personal','gift','season') and gift_box_count is null;
create or replace function public.create_pending_order_with_gift_boxes(
 p_client_reference uuid,p_guest_token_hash text,p_customer_name text,p_email text,p_phone text,p_delivery_method text,
 p_zonecode text,p_road_address text,p_jibun_address text,p_detail_address text,p_building_name text,p_bname text,
 p_memo_type text,p_memo_text text,p_items jsonb,p_gift_purpose text,p_expected_gift_fee integer,p_gift_box_count integer,p_gift_packaging_note text
) returns table(order_id uuid,order_number text,total integer,order_name text,token_matches boolean)
language plpgsql set search_path = public as $$
declare
 s public.gift_packaging_settings%rowtype;
 existing public.orders%rowtype;
 created record;
 fee integer := 0;
 units integer;
 note text := coalesce(trim(p_gift_packaging_note),'');
 label text;
 today date := (now() at time zone 'Asia/Seoul')::date;
 cutoff date;
begin
 perform pg_advisory_xact_lock(20261006,710);
 if p_gift_purpose is null or p_gift_purpose not in ('personal','gift','season') then raise exception 'gift_invalid'; end if;
 if p_expected_gift_fee is null or p_expected_gift_fee < 0 then raise exception 'gift_invalid'; end if;
 if p_gift_box_count is null or p_gift_box_count < 0 or p_gift_box_count > 400 or char_length(note)>500 or (p_gift_purpose='personal' and (p_gift_box_count<>0 or note<>'')) or (p_gift_purpose<>'personal' and p_gift_box_count<1) then raise exception 'gift_box_invalid'; end if;
 select * into existing from public.orders o where o.client_reference=p_client_reference;
 if found then
   if existing.guest_access_token_hash is distinct from p_guest_token_hash then
     return query select existing.id,existing.order_number,existing.total,''::text,false;
     return;
   end if;
   if coalesce(existing.gift_purpose,'personal') <> p_gift_purpose or existing.gift_packaging_fee <> p_expected_gift_fee or existing.delivery_method <> p_delivery_method or coalesce(existing.gift_box_count,case when existing.gift_purpose in ('gift','season') then 1 else 0 end)<>p_gift_box_count or coalesce(existing.gift_packaging_note,'')<>note then raise exception 'gift_changed'; end if;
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
 fee:=fee*p_gift_box_count;
 if fee<>p_expected_gift_fee then raise exception 'gift_changed'; end if;
 select * into created from public.create_pending_order(p_client_reference,p_guest_token_hash,p_customer_name,p_email,p_phone,p_delivery_method,p_zonecode,p_road_address,p_jibun_address,p_detail_address,p_building_name,p_bname,p_memo_type,p_memo_text,p_items);
 select coalesce(sum(oi.quantity),0)::integer into units from public.order_items oi where oi.order_id=created.order_id;
 if p_gift_box_count>units or (p_gift_box_count>1 and p_gift_box_count<units and note='') then raise exception 'gift_box_invalid'; end if;
 update public.orders o set gift_purpose=p_gift_purpose,gift_label=label,gift_box_count=p_gift_box_count,gift_packaging_note=nullif(note,''),gift_packaging_fee=fee,total=o.total+fee,final_amount=coalesce(o.final_amount,o.total)+fee where o.id=created.order_id;
 return query select created.order_id,created.order_number,created.total+fee,created.order_name,created.token_matches;
end;
$$;
revoke all on function public.create_pending_order_with_gift_boxes(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,text,integer,integer,text) from public,anon,authenticated;
grant execute on function public.create_pending_order_with_gift_boxes(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,text,integer,integer,text) to service_role;
