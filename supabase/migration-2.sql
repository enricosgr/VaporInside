-- =====================================================================
-- Vapor Inside – Aggiornamento 2 (sicurezza, cestino, miniature, backup)
-- Da eseguire UNA VOLTA in Supabase → SQL Editor → New query → Run.
-- Si può rieseguire senza danni.
--
-- In linea con il Security Advisor di Supabase: nessuna funzione SECURITY DEFINER.
-- is_admin() diventa SECURITY INVOKER e i visitatori (anon) non la usano mai.
-- =====================================================================

-- 1. Nuove colonne: cestino, miniatura copertina, nomi degli autori
alter table public.product_reviews add column if not exists deleted_at      timestamptz;
alter table public.product_reviews add column if not exists thumb_url       text;
alter table public.product_reviews add column if not exists created_by_name text;
alter table public.product_reviews add column if not exists updated_by_name text;

-- 2. Tabella admins: ognuno (se autenticato) può vedere SOLO la propria riga; nessuna scrittura dal sito
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "admin: vede solo se stesso" on public.admins;
create policy "admin: vede solo se stesso" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- 3. is_admin(): SECURITY INVOKER, search_path vuoto, nomi qualificati; solo per utenti autenticati
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4. Funzioni non più necessarie (erano SECURITY DEFINER)
drop function if exists public.admin_labels();
drop function if exists public.export_reviews();

-- 5. Trigger: data, autore e nome dell'autore compilati in automatico
create or replace function public.product_reviews_stamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid  uuid := (select auth.uid());
  name text;
begin
  -- Modifiche fatte a mano dall'SQL Editor (nessun utente collegato): nessun intervento automatico
  if uid is null then
    return new;
  end if;
  select a.label into name from public.admins a where a.user_id = uid;
  if tg_op = 'INSERT' then
    new.created_by      := uid;
    new.created_by_name := name;
    new.created_at      := now();
  else
    new.created_by      := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at      := old.created_at;
  end if;
  new.updated_by      := uid;
  new.updated_by_name := name;
  new.updated_at      := now();
  return new;
end;
$$;

drop trigger if exists product_reviews_stamp on public.product_reviews;
create trigger product_reviews_stamp
  before insert or update on public.product_reviews
  for each row execute function public.product_reviews_stamp();

-- 6. Recupera i nomi degli autori per le recensioni già esistenti
update public.product_reviews r set
  created_by_name = coalesce(r.created_by_name, (select a.label from public.admins a where a.user_id = r.created_by)),
  updated_by_name = coalesce(r.updated_by_name, (select a.label from public.admins a where a.user_id = r.updated_by));

-- 7. Lettura: i visitatori vedono solo le recensioni pubblicate (senza is_admin);
--    gli amministratori vedono anche bozze e cestino.
drop policy if exists "lettura pubblica delle recensioni pubblicate" on public.product_reviews;
drop policy if exists "visitatori: solo recensioni pubblicate" on public.product_reviews;
drop policy if exists "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews;
create policy "visitatori: solo recensioni pubblicate" on public.product_reviews
  for select to anon using (published = true and deleted_at is null);
create policy "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews
  for select to authenticated using ((published = true and deleted_at is null) or (select public.is_admin()));

-- 8. Scrittura: solo amministratori
drop policy if exists "solo admin inserisce" on public.product_reviews;
create policy "solo admin inserisce" on public.product_reviews
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "solo admin modifica" on public.product_reviews;
create policy "solo admin modifica" on public.product_reviews
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "solo admin elimina" on public.product_reviews;
create policy "solo admin elimina" on public.product_reviews
  for delete to authenticated using ((select public.is_admin()));

-- 9. Colonne: i visitatori leggono solo quelle pubbliche (non chi ha scritto la recensione)
revoke select on public.product_reviews from anon;
grant select (id, created_at, updated_at, slug, category, product_name, brand, price, rating,
              pros, cons, body, video_url, images, thumb_url, available, published, deleted_at)
  on public.product_reviews to anon;
grant select, insert, update, delete on public.product_reviews to authenticated;

-- 10. Foto: lettura pubblica tramite link; caricamento/modifica/eliminazione solo amministratori
drop policy if exists "foto: solo admin carica" on storage.objects;
create policy "foto: solo admin carica" on storage.objects
  for insert to authenticated with check (bucket_id = 'review-images' and (select public.is_admin()));
drop policy if exists "foto: solo admin modifica" on storage.objects;
create policy "foto: solo admin modifica" on storage.objects
  for update to authenticated using (bucket_id = 'review-images' and (select public.is_admin()))
  with check (bucket_id = 'review-images' and (select public.is_admin()));
drop policy if exists "foto: solo admin elimina" on storage.objects;
create policy "foto: solo admin elimina" on storage.objects
  for delete to authenticated using (bucket_id = 'review-images' and (select public.is_admin()));

-- Controllo finale: deve restituire 2 righe (i due amministratori)
select a.label, u.email from public.admins a join auth.users u on u.id = a.user_id;
