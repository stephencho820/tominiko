-- Separate, durable administrative notices for advertising consent. No campaign or
-- transactional-mail settings are changed. Never reactivate a deleted opt-in.
create extension if not exists pg_net;
create table public.casa_consent_notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete cascade,
  token uuid not null,
  topic text not null check (topic in ('letter','coupon')),
  kind text not null check (kind in ('opt_in','opt_out','check')),
  cycle integer not null default 0,
  action_at timestamptz not null,
  email_hash bytea not null,
  created_at timestamptz not null default now(),
  state text not null default 'waiting' check(state in ('waiting','sending','sent','skipped')),
  locked_at timestamptz,
  retry_at timestamptz not null default now(),
  sent_at timestamptz,
  unique(token,kind,cycle)
);
alter table public.casa_consent_notices enable row level security;
revoke all on public.casa_consent_notices from public,anon,authenticated;
grant select,insert,update,delete on public.casa_consent_notices to service_role;
create index casa_consent_notices_due on public.casa_consent_notices(state,retry_at,created_at);

create function public.casa_record_consent() returns trigger
language plpgsql security definer set search_path='' as $$
declare o public.casa_mail_optins; address text; hashed bytea;
begin
  if tg_op='INSERT' then o:=new; else o:=old; end if;
  select email into address from auth.users where id=o.user_id and deleted_at is null;
  if address is null then return null; end if;
  hashed:=extensions.digest(lower(address),'sha256');
  -- Email change automatically withdraws the old address; don't notify a new
  -- address about an old address's consent. An account deletion also skips.
  if tg_op='DELETE' and exists (
    select 1 from public.casa_consent_notices
    where token=o.token and kind='opt_in' and email_hash<>hashed
  ) then return null; end if;
  insert into public.casa_consent_notices(member_id,token,topic,kind,action_at,email_hash)
  values(o.user_id,o.token,o.topic,case when tg_op='INSERT' then 'opt_in' else 'opt_out' end,
    case when tg_op='INSERT' then o.opted_at else now() end,hashed)
  on conflict(token,kind,cycle) do nothing;
  return null;
end $$;
revoke all on function public.casa_record_consent() from public,anon,authenticated;
create trigger casa_record_consent after insert or delete on public.casa_mail_optins
for each row execute function public.casa_record_consent();

-- A consent recorded just before deployment still receives its original-date
-- receipt; no enrollments are created or modified.
insert into public.casa_consent_notices(member_id,token,topic,kind,action_at,email_hash)
select o.user_id,o.token,o.topic,'opt_in',o.opted_at,extensions.digest(lower(u.email),'sha256')
from public.casa_mail_optins o join auth.users u on u.id=o.user_id
where u.email is not null and u.deleted_at is null and o.opted_at>=now()-interval '14 days'
on conflict(token,kind,cycle) do nothing;

-- Once per two-year anniversary, queue the check 30 days early.
create function public.casa_queue_consent_checks() returns void
language sql security definer set search_path='' as $$
  insert into public.casa_consent_notices(member_id,token,topic,kind,cycle,action_at,email_hash)
  select o.user_id,o.token,o.topic,'check',v.cycle,o.opted_at,extensions.digest(lower(u.email),'sha256')
  from public.casa_mail_optins o join auth.users u on u.id=o.user_id
  cross join lateral (
    select (extract(year from age((now() at time zone 'Asia/Seoul')::date+30,
                   (o.opted_at at time zone 'Asia/Seoul')::date))::int / 2) as cycle
  ) v
  where v.cycle>0 and u.email_confirmed_at is not null and u.email is not null and u.deleted_at is null
  on conflict(token,kind,cycle) do nothing;
$$;
revoke all on function public.casa_queue_consent_checks() from public,anon,authenticated;
grant execute on function public.casa_queue_consent_checks() to service_role;

-- Claim independently of the promotional queue; retry expired locks and failed
-- transmissions, and never send to an unverified or changed email address.
create function public.casa_claim_consent_notice()
returns table(job uuid,kind text,topic text,action_at timestamptz,unsubscribe uuid,recipient text)
language plpgsql security definer set search_path='' as $$
begin
  update public.casa_consent_notices n set state='skipped'
  where n.state in ('waiting','sending') and (
    not exists(select 1 from auth.users u where u.id=n.member_id and u.deleted_at is null
      and u.email is not null and extensions.digest(lower(u.email),'sha256')=n.email_hash)
    or (n.kind='check' and not exists(select 1 from public.casa_mail_optins o where o.token=n.token))
  );
  return query
  with claimed as (
    update public.casa_consent_notices n set state='sending',locked_at=now()
    where n.id=(
      select w.id from public.casa_consent_notices w join auth.users u on u.id=w.member_id
      where (w.state='waiting' or (w.state='sending' and w.locked_at<now()-interval '15 minutes'))
        and w.retry_at<=now() and u.email_confirmed_at is not null and u.deleted_at is null
        and extensions.digest(lower(u.email),'sha256')=w.email_hash
      order by w.created_at,w.id limit 1 for update of w skip locked)
    returning n.*
  )
  select c.id,c.kind,c.topic,c.action_at,c.token,u.email::text
  from claimed c join auth.users u on u.id=c.member_id;
end $$;
revoke all on function public.casa_claim_consent_notice() from public,anon,authenticated;
grant execute on function public.casa_claim_consent_notice() to service_role;

-- Sign requests without exposing the Vault key in the cron definition or the
-- HTTP queue. The API verifies a narrow, short-lived signature before any work.
do $$ begin
  if not exists(select 1 from vault.secrets where name='casa_consent_cron_signing_key') then
    perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'casa_consent_cron_signing_key');
  end if;
end $$;
create function public.casa_consent_dispatch_authorized(stamp bigint,signature text) returns boolean
language sql security definer set search_path='' as $$
  select coalesce(abs(extract(epoch from clock_timestamp())-stamp)<=300
  and signature=encode(extensions.hmac(stamp::text,(
    select decrypted_secret from vault.decrypted_secrets where name='casa_consent_cron_signing_key'
  ),'sha256'),'hex'),false)
$$;
revoke all on function public.casa_consent_dispatch_authorized(bigint,text) from public,anon,authenticated;
grant execute on function public.casa_consent_dispatch_authorized(bigint,text) to service_role;

create function public.casa_dispatch_consent() returns bigint
language plpgsql security definer set search_path='' as $$
declare stamp bigint; sig text;
begin
  stamp:=extract(epoch from clock_timestamp())::bigint;
  select encode(extensions.hmac(stamp::text,decrypted_secret,'sha256'),'hex') into sig
  from vault.decrypted_secrets where name='casa_consent_cron_signing_key';
  return net.http_post(url:='https://tominiko.vercel.app/api/mail/consent-cron',
    headers:=jsonb_build_object('Content-Type','application/json','X-Casa-Stamp',stamp::text,'X-Casa-Signature',sig),
    body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function public.casa_dispatch_consent() from public,anon,authenticated;
-- No email is sent by the migration. The scheduled worker processes only
-- authenticated members' administrative notices, never the campaign queue.
-- Enable the named cron only in the live project, after the production route is verified:
-- select cron.schedule('casa-consent-notices','13 */6 * * *','select public.casa_dispatch_consent()');
