create table public.casa_mail_optins (
 user_id uuid references auth.users(id) on delete cascade,
 topic text check(topic in ('letter','coupon')),
 token uuid not null unique default gen_random_uuid(),
 opted_at timestamptz not null default now(),
 primary key(user_id,topic)
);
create table public.casa_mail_queue (
 id uuid primary key default gen_random_uuid(),
 topic text not null, source_key text not null,
 token uuid not null references public.casa_mail_optins(token) on delete cascade,
 state text not null default 'waiting', created_at timestamptz not null default now(),
 unique(topic,source_key,token)
);
create index casa_mail_pending on public.casa_mail_queue(state,created_at);
alter table public.casa_mail_queue enable row level security;
alter table public.casa_mail_optins enable row level security;
revoke all on public.casa_mail_queue,public.casa_mail_optins from public,anon,authenticated;
grant all on public.casa_mail_queue,public.casa_mail_optins to service_role;

create function public.casa_signup_mail() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
   delete from public.casa_mail_optins where user_id=new.id;
 elsif new.email is not null then
   insert into public.casa_mail_optins(user_id,topic)
   select new.id,t from (values ('letter'),('coupon')) v(t)
   where new.raw_user_meta_data->('casa_optin_'||t)='true'::jsonb;
 end if;
 return new;
end $$;
revoke all on function public.casa_signup_mail() from public,anon,authenticated;
create trigger casa_signup_mail after insert on auth.users for each row execute function public.casa_signup_mail();
create trigger casa_changed_mail after update of email on auth.users for each row
 when (old.email is distinct from new.email) execute function public.casa_signup_mail();

create function public.casa_set_mail(member uuid,letters boolean,coupons boolean) returns void
language plpgsql set search_path='' as $$
begin
 perform 1 from auth.users where id=member and email_confirmed_at is not null for update;
 if not found then raise exception 'verified email required'; end if;
 delete from public.casa_mail_optins where user_id=member and
 ((topic='letter' and not letters) or (topic='coupon' and not coupons));
 insert into public.casa_mail_optins(user_id,topic)
 select member,t from (values ('letter',letters),('coupon',coupons)) v(t,enabled)
 where enabled on conflict do nothing;
end $$;
alter function public.casa_set_mail(uuid,boolean,boolean) security definer;
revoke all on function public.casa_set_mail(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.casa_set_mail(uuid,boolean,boolean) to service_role;

alter table public.text_posts add column casa_first_publication boolean not null default false,
 add column casa_send boolean not null default false;
update public.text_posts set casa_first_publication=true where published_at is not null;
alter table public.season_coupons add column casa_send boolean not null default false;
create function public.casa_enqueue() returns trigger language plpgsql security definer set search_path='' as $$
declare category text; source_id text;
begin
 if tg_table_name='text_posts' then
   if tg_op='UPDATE' and old.casa_first_publication then
     new.casa_first_publication:=true; return new;
   end if;
   if new.published_at is null then return new; end if;
   new.casa_first_publication:=true;
   category:='letter'; source_id:=new.id::text;
 else
   if not new.active or new.ends_at<=now() then return new; end if;
   category:='coupon'; source_id:=new.code;
 end if;
 if new.casa_send then
   insert into public.casa_mail_queue(topic,source_key,token)
   select category,source_id,o.token from public.casa_mail_optins o join auth.users u on u.id=o.user_id
   where o.topic=category and u.email_confirmed_at is not null and u.email is not null
   and u.deleted_at is null on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.casa_enqueue() from public,anon,authenticated;
create trigger casa_post_mail before insert or update on public.text_posts for each row execute function public.casa_enqueue();
create trigger casa_coupon_mail before insert on public.season_coupons for each row execute function public.casa_enqueue();

create function public.casa_claim_mail() returns table(job uuid,kind text,source_id text,unsubscribe uuid,recipient text)
language sql security definer set search_path='' as $$
 with claimed as (
 update public.casa_mail_queue q set state='sending'
 where q.id=(select w.id from public.casa_mail_queue w where w.state='waiting'
 order by w.created_at,w.id limit 1 for update skip locked)
 returning q.*
 )
 select c.id,c.topic,c.source_key,c.token,u.email::text from claimed c
 join public.casa_mail_optins o on o.token=c.token and c.topic=o.topic
 join auth.users u on u.id=o.user_id where u.email_confirmed_at is not null and u.deleted_at is null
$$;
revoke all on function public.casa_claim_mail() from public,anon,authenticated;
grant execute on function public.casa_claim_mail() to service_role;