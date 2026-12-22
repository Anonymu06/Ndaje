-- DOTS — configuration Supabase (v2 corrigée). Peut être relancée sans risque sur une base existante.

grant usage on schema public to authenticated;

-- 1. État personnel ----------------------------------------------------------
create table if not exists public.dots_user_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.dots_user_states enable row level security;
grant select, insert, update, delete on table public.dots_user_states to authenticated;

drop policy if exists "Lecture de son propre etat DOTS" on public.dots_user_states;
create policy "Lecture de son propre etat DOTS" on public.dots_user_states
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Ecriture de son propre etat DOTS" on public.dots_user_states;
create policy "Ecriture de son propre etat DOTS" on public.dots_user_states
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Mise a jour de son propre etat DOTS" on public.dots_user_states;
create policy "Mise a jour de son propre etat DOTS" on public.dots_user_states
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Réunions partagées et membres ---------------------------------------------
create table if not exists public.dots_shared_meetings (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  session_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.dots_meeting_members (
  meeting_id text not null references public.dots_shared_meetings(id) on delete cascade,
  member_email text not null,
  role text not null check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (meeting_id, member_email)
);

alter table public.dots_shared_meetings enable row level security;
alter table public.dots_meeting_members enable row level security;
grant select, insert, update, delete on table public.dots_shared_meetings to authenticated;
grant select, insert, update, delete on table public.dots_meeting_members to authenticated;

-- 3. Fonctions security definer : cassent la récursion entre les deux tables ----------
create or replace function public.dots_is_meeting_owner(mid text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.dots_shared_meetings where id = mid and owner_id = auth.uid())
$$;

create or replace function public.dots_meeting_role(mid text)
returns text language sql security definer stable set search_path = public as $$
  select role from public.dots_meeting_members
  where meeting_id = mid and lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1
$$;

revoke all on function public.dots_is_meeting_owner(text) from public, anon;
revoke all on function public.dots_meeting_role(text) from public, anon;
grant execute on function public.dots_is_meeting_owner(text) to authenticated;
grant execute on function public.dots_meeting_role(text) to authenticated;

-- 4. Le propriétaire d'une réunion ne peut plus être changé par un éditeur ------------
create or replace function public.dots_lock_owner()
returns trigger language plpgsql set search_path = public as $func$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'owner_id est immuable';
  end if;
  return new;
end;
$func$;
revoke all on function public.dots_lock_owner() from public, anon, authenticated;

drop trigger if exists dots_lock_owner on public.dots_shared_meetings;
create trigger dots_lock_owner before update on public.dots_shared_meetings
  for each row execute function public.dots_lock_owner();

-- 5. Règles RLS : dots_shared_meetings --------------------------------------------------
drop policy if exists "Lecture reunion partagee" on public.dots_shared_meetings;
create policy "Lecture reunion partagee" on public.dots_shared_meetings
  for select to authenticated
  using (owner_id = auth.uid() or public.dots_meeting_role(id) is not null);

drop policy if exists "Creation reunion partagee" on public.dots_shared_meetings;
create policy "Creation reunion partagee" on public.dots_shared_meetings
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "Modification reunion partagee" on public.dots_shared_meetings;
create policy "Modification reunion partagee" on public.dots_shared_meetings
  for update to authenticated
  using (owner_id = auth.uid() or public.dots_meeting_role(id) = 'editor')
  with check (owner_id = auth.uid() or public.dots_meeting_role(id) = 'editor');

drop policy if exists "Suppression reunion partagee" on public.dots_shared_meetings;
create policy "Suppression reunion partagee" on public.dots_shared_meetings
  for delete to authenticated using (owner_id = auth.uid());

-- 6. Règles RLS : dots_meeting_members --------------------------------------------------
drop policy if exists "Lecture membres reunion" on public.dots_meeting_members;
create policy "Lecture membres reunion" on public.dots_meeting_members
  for select to authenticated
  using (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')) or public.dots_is_meeting_owner(meeting_id));

drop policy if exists "Gestion membres par proprietaire" on public.dots_meeting_members;
create policy "Gestion membres par proprietaire" on public.dots_meeting_members
  for all to authenticated
  using (public.dots_is_meeting_owner(meeting_id))
  with check (public.dots_is_meeting_owner(meeting_id));
