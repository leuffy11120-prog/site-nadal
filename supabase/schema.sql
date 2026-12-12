-- =============================================================================
-- Table « releves » et règles de sécurité (Row Level Security).
-- À copier-coller en entier dans Supabase > SQL Editor > New query > Run.
-- Vous pouvez le relancer sans risque : il ne supprime aucune donnée.
-- =============================================================================

-- 1. La table. « user_id » relie chaque relevé à votre compte : c'est ce qui
--    permet aux règles de sécurité de savoir à qui il appartient.
create table if not exists public.releves (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  matiere     text not null check (char_length(matiere) between 1 and 60),
  prix        numeric(10, 3) not null check (prix > 0 and prix < 1000),
  created_at  timestamptz not null default now()
);

create index if not exists releves_user_date on public.releves (user_id, date desc);

-- 2. On active la sécurité ligne par ligne : sans règle, PERSONNE ne voit rien.
alter table public.releves enable row level security;

-- On retire tout droit aux visiteurs non connectés (rôle « anon »).
revoke all on public.releves from anon;
grant select, insert, update, delete on public.releves to authenticated;

-- 3. Les règles : une personne connectée ne voit et ne modifie que SES relevés.
drop policy if exists "lire mes releves" on public.releves;
create policy "lire mes releves" on public.releves
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ajouter mes releves" on public.releves;
create policy "ajouter mes releves" on public.releves
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "modifier mes releves" on public.releves;
create policy "modifier mes releves" on public.releves
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "supprimer mes releves" on public.releves;
create policy "supprimer mes releves" on public.releves
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Vérification (facultatif) : doit afficher « true » dans la colonne rowsecurity.
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'releves';
