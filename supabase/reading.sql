-- Run once in a dedicated Supabase project. No service key in Pages.
begin;
create function public.digest_owner() returns boolean
language sql stable security definer set search_path = '' as $$
 select coalesce((auth.jwt()->'app_metadata'->>'provider')='github'
   and exists(select 1 from auth.identities i where i.user_id=auth.uid()
     and i.provider='github' and i.provider_id='22570997'),false)
$$;
revoke all on function public.digest_owner() from public,anon;
grant execute on function public.digest_owner() to authenticated;
create table public.digest_reading (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null default 1 check (revision>0),
 records jsonb not null check(jsonb_typeof(records)='object')
);
alter table public.digest_reading enable row level security;
revoke all on public.digest_reading from public,anon,authenticated;
grant select,insert(records),update(records,revision) on public.digest_reading to authenticated;
create policy only_qliugithub on public.digest_reading for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.digest_owner()))
 with check (owner_id=(select auth.uid()) and (select public.digest_owner()));
commit;
