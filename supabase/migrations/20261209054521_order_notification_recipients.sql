create table if not exists public.order_notification_recipients (
 email text primary key check (email = lower(btrim(email)) and email ~ '^[A-Za-z0-9._%+!-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);
alter table public.order_notification_recipients enable row level security;
revoke all on public.order_notification_recipients from public, anon, authenticated;
grant select on public.order_notification_recipients to service_role;
