create table public.digest_sections (id text primary key, payload jsonb not null);
alter table public.digest_sections enable row level security;
revoke all on public.digest_sections from public,anon,authenticated;
grant select on public.digest_sections to authenticated;
grant select,insert,update on public.digest_sections to service_role;
create policy owner_only_read on public.digest_sections for select to authenticated using ((select public.digest_owner()));