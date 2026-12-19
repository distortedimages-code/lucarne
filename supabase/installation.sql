-- Lucarne : installation dans ton projet Supabase.
-- À coller une seule fois dans Supabase → SQL Editor → New query, puis « Run ». Peut être relancé sans risque.
-- Crée : une table « lucarne_dossier » (une ligne par compte), une fonction qui publie sans jamais écraser
-- une version plus récente, et un rangement privé « lucarne » pour les fichiers.
-- Chaque compte ne voit et ne modifie que ses propres données (règles RLS).

create table if not exists public.lucarne_dossier (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  version bigint not null default 0,
  manifeste jsonb not null default '{}'::jsonb,
  appareil text,
  maj_le timestamptz not null default now()
);

alter table public.lucarne_dossier enable row level security;
revoke all on public.lucarne_dossier from anon;
grant select, insert, update on public.lucarne_dossier to authenticated;

drop policy if exists "lucarne_lire" on public.lucarne_dossier;
create policy "lucarne_lire" on public.lucarne_dossier
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "lucarne_creer" on public.lucarne_dossier;
create policy "lucarne_creer" on public.lucarne_dossier
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "lucarne_modifier" on public.lucarne_dossier;
create policy "lucarne_modifier" on public.lucarne_dossier
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Publication : n'aboutit que si la version attendue est encore la dernière. Sinon renvoie null (conflit).
create or replace function public.lucarne_publier(p_attendu bigint, p_manifeste jsonb, p_appareil text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v bigint;
begin
  if auth.uid() is null then
    raise exception 'connexion requise';
  end if;
  if p_attendu = 0 then
    insert into public.lucarne_dossier (user_id, version, manifeste, appareil, maj_le)
    values (auth.uid(), 1, p_manifeste, left(p_appareil, 60), now())
    on conflict (user_id) do nothing
    returning version into v;
  else
    update public.lucarne_dossier
       set version = version + 1, manifeste = p_manifeste, appareil = left(p_appareil, 60), maj_le = now()
     where user_id = auth.uid() and version = p_attendu
    returning version into v;
  end if;
  return v;
end;
$$;

revoke all on function public.lucarne_publier(bigint, jsonb, text) from public, anon;
grant execute on function public.lucarne_publier(bigint, jsonb, text) to authenticated;

-- Rangement privé des fichiers : chaque compte n'accède qu'à son propre dossier « <identifiant>/… ».
insert into storage.buckets (id, name, public)
values ('lucarne', 'lucarne', false)
on conflict (id) do nothing;

drop policy if exists "lucarne_objets_lire" on storage.objects;
create policy "lucarne_objets_lire" on storage.objects
  for select to authenticated
  using (bucket_id = 'lucarne' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "lucarne_objets_ajouter" on storage.objects;
create policy "lucarne_objets_ajouter" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'lucarne' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "lucarne_objets_supprimer" on storage.objects;
create policy "lucarne_objets_supprimer" on storage.objects
  for delete to authenticated
  using (bucket_id = 'lucarne' and (storage.foldername(name))[1] = auth.uid()::text);
