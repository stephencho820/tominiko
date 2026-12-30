CREATE OR REPLACE FUNCTION public.enforce_size_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v jsonb;
  ids text[] := '{}';
  sizes text[] := '{}';
  total_stock bigint := 0;
  expected text[];
begin
  if new.product_format = 'beans' then
    expected := array['150g','400g'];
  elsif new.product_format = 'coffee_bag' then
    expected := array['1개입','5개입','10개입'];
  elsif new.product_format = 'bundle' then
    expected := array['1세트'];
  elsif new.product_format = 'merchandise' then
    expected := array['1개','XS','S','M','L','XL','XXL','FREE'];
    new.product_type := 'merchandise';
    new.sales_channels := array['online'];
    new.discovery_tags := case when '커피 용품' = any(new.discovery_tags) then array['커피 용품'] else array['굿즈'] end;
  else
    raise exception 'Invalid product format';
  end if;

  if jsonb_typeof(new.variants) is distinct from 'array'
    or (new.product_format <> 'merchandise' and jsonb_array_length(new.variants) <> array_length(expected,1))
    or (new.product_format = 'merchandise' and jsonb_array_length(new.variants) not between 1 and array_length(expected,1))
  then raise exception 'Wrong inventory option count'; end if;

  for v in select value from jsonb_array_elements(new.variants) loop
    if jsonb_typeof(v->'id') is distinct from 'string'
      or (v->>'id') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'
      or jsonb_typeof(v->'size') is distinct from 'string'
      or not ((v->>'size') = any(expected))
      or v->>'id' = any(ids) or v->>'size' = any(sizes)
      or jsonb_typeof(v->'price') is distinct from 'number'
      or (v->>'price') !~ '^[0-9]+$'
      or (v->>'price')::bigint not between 1 and 2147483647
      or jsonb_typeof(v->'stock') is distinct from 'number'
      or (v->>'stock') !~ '^[0-9]+$'
      or (v->>'stock')::bigint not between 0 and 2147483647
      or jsonb_typeof(v->'available') is distinct from 'boolean'
      or (v ? 'salePrice' and v->'salePrice' <> 'null'::jsonb
        and (jsonb_typeof(v->'salePrice') <> 'number'
        or (v->>'salePrice') !~ '^[0-9]+$'
        or (v->>'salePrice')::bigint not between 1 and (v->>'price')::bigint))
      or v ? 'grindType'
    then raise exception 'Invalid inventory option'; end if;

    ids := array_append(ids, v->>'id');
    sizes := array_append(sizes, v->>'size');
    total_stock := total_stock + (v->>'stock')::bigint;
    if new.product_format = 'beans' then
      if v->>'size' = '150g' then
        new.price_150g_original := (v->>'price')::integer;
        new.price_150g := coalesce((v->>'salePrice')::integer,(v->>'price')::integer);
      else
        new.price_400g_original := (v->>'price')::integer;
        new.price_400g := coalesce((v->>'salePrice')::integer,(v->>'price')::integer);
      end if;
    end if;
  end loop;
  if total_stock > 2147483647 then raise exception 'Inventory too large'; end if;
  if new.product_format in ('coffee_bag','bundle','merchandise') then
    new.price_150g := 0;
    new.price_400g := 0;
    new.price_150g_original := null;
    new.price_400g_original := null;
    new.todays_roast := false;
  end if;

  new.stock_quantity := total_stock;
  new.sale_price := null;
  new.active := new.status in ('active','sold-out');
  if new.status is distinct from 'active' then new.todays_roast := false; end if;
  if new.todays_roast and (tg_op = 'INSERT' or not old.todays_roast) then
    update public.products set todays_roast = false where todays_roast and id <> new.id;
  end if;
  return new;
end $function$;
