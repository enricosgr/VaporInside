-- =====================================================================
-- Vapor Inside – Aggiornamento 2 (sicurezza, cestino, miniature, backup)
-- Da eseguire UNA VOLTA in Supabase → SQL Editor → New query → Run.
-- Si può rieseguire senza danni.
-- =====================================================================

-- 1. Nuove colonne: cestino e miniatura della copertina
alter table public.product_reviews add column if not exists deleted_at timestamptz;
alter table public.product_reviews add column if not exists thumb_url  text;

-- 2. Lettura: i visitatori vedono solo le recensioni pubblicate e non nel cestino.
--    I visitatori non usano is_admin(): così la funzione può restare riservata agli utenti autenticati
--    (come suggerisce il Security Advisor di Supabase).
drop policy if exists "lettura pubblica delle recensioni pubblicate" on public.product_reviews;
drop policy if exists "visitatori: solo recensioni pubblicate" on public.product_reviews;
drop policy if exists "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews;
-- Visitatori: regola semplice, senza chiamare is_admin() (che ai visitatori non serve).
create policy "visitatori: solo recensioni pubblicate" on public.product_reviews
  for select to anon using (published = true and deleted_at is null);
-- Utenti autenticati: le pubblicate; gli amministratori vedono anche bozze e cestino.
create policy "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews
  for select to authenticated using ((published = true and deleted_at is null) or public.is_admin());

-- 3. I visitatori leggono solo le colonne pubbliche (non gli ID degli amministratori)
revoke select on public.product_reviews from anon;
grant select (id, created_at, updated_at, slug, category, product_name, brand, price, rating,
              pros, cons, body, video_url, images, thumb_url, available, published, deleted_at)
  on public.product_reviews to anon;
grant select on public.product_reviews to authenticated;

-- 4. Backup completo (bozze e cestino compresi): solo per gli amministratori
create or replace function public.export_reviews()
returns setof public.product_reviews
language sql
stable
security definer
set search_path = public
as $$
  select * from public.product_reviews where public.is_admin() order by created_at;
$$;
revoke all on function public.export_reviews() from public;
grant execute on function public.export_reviews() to authenticated;

-- 5. is_admin() solo per gli utenti autenticati (ai visitatori non serve più)
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
