-- =====================================================================
-- Vapor Inside – Recensioni prodotti
-- Da eseguire UNA VOLTA in Supabase → SQL Editor → New query → Run.
-- Si può rieseguire senza danni (crea solo ciò che manca).
-- Progetto già creato con una versione precedente? Esegui invece supabase/migration-2.sql.
-- =====================================================================

-- ---------- 1. Amministratori (solo 2: proprietario del progetto + gestore) ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  label   text
);
-- Nessuna regola (policy) = dal sito non si può né leggere né modificare questa tabella.
alter table public.admins enable row level security;

-- Vero solo se chi fa la richiesta è uno dei due amministratori.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Nomi dei due amministratori (per "scritta da / modificata da"): restituisce righe solo a un admin.
create or replace function public.admin_labels()
returns table (user_id uuid, label text)
language sql
stable
security definer
set search_path = public
as $$
  select a.user_id, a.label from public.admins a where public.is_admin();
$$;
revoke all on function public.admin_labels() from public;
grant execute on function public.admin_labels() to authenticated;

-- ---------- 2. Recensioni ----------
create table if not exists public.product_reviews (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid references auth.users (id) on delete set null,
  updated_by   uuid references auth.users (id) on delete set null,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category     text not null check (category in ('sigarette-elettroniche', 'atomizzatori', 'box', 'liquidi')),
  product_name text not null check (char_length(product_name) between 2 and 120),
  brand        text,
  price        numeric(8,2) check (price is null or price >= 0),
  rating       int  not null check (rating between 1 and 5),
  pros         text[] not null default '{}',
  cons         text[] not null default '{}',
  body         text not null default '',
  video_url    text,
  images       text[] not null default '{}',
  available    boolean not null default true,
  published    boolean not null default true,
  deleted_at   timestamptz,          -- valorizzata = nel cestino
  thumb_url    text                  -- miniatura leggera della copertina
);
create index if not exists product_reviews_category_idx on public.product_reviews (category, published);

-- Compila in automatico chi ha creato / modificato e la data di modifica.
create or replace function public.product_reviews_stamp()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists product_reviews_stamp on public.product_reviews;
create trigger product_reviews_stamp
  before insert or update on public.product_reviews
  for each row execute function public.product_reviews_stamp();

alter table public.product_reviews enable row level security;

drop policy if exists "lettura pubblica delle recensioni pubblicate" on public.product_reviews;
drop policy if exists "visitatori: solo recensioni pubblicate" on public.product_reviews;
drop policy if exists "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews;
-- Visitatori: regola semplice, senza chiamare is_admin() (che ai visitatori non serve).
create policy "visitatori: solo recensioni pubblicate" on public.product_reviews
  for select to anon using (published = true and deleted_at is null);
-- Utenti autenticati: le pubblicate; gli amministratori vedono anche bozze e cestino.
create policy "utenti autenticati: pubblicate, e tutto per gli admin" on public.product_reviews
  for select to authenticated using ((published = true and deleted_at is null) or public.is_admin());

drop policy if exists "solo admin inserisce" on public.product_reviews;
create policy "solo admin inserisce" on public.product_reviews
  for insert to authenticated with check (public.is_admin());

drop policy if exists "solo admin modifica" on public.product_reviews;
create policy "solo admin modifica" on public.product_reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "solo admin elimina" on public.product_reviews;
create policy "solo admin elimina" on public.product_reviews
  for delete to authenticated using (public.is_admin());

-- Permessi di base sulle tabelle (i progetti Supabase recenti non li danno più in automatico).
-- Le regole RLS qui sopra decidono poi riga per riga cosa è davvero consentito.
grant usage on schema public to anon, authenticated;
-- I visitatori leggono solo le colonne pubbliche (non gli ID degli amministratori).
grant select (id, created_at, updated_at, slug, category, product_name, brand, price, rating,
              pros, cons, body, video_url, images, thumb_url, available, published, deleted_at)
  on public.product_reviews to anon;
grant select on public.product_reviews to authenticated;
grant insert, update, delete on public.product_reviews to authenticated;
-- Nessun permesso su public.admins: dal sito resta illeggibile e immodificabile.

-- Backup completo (bozze e cestino compresi): solo per gli amministratori.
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

-- ---------- 3. Foto (archivio pubblico in lettura, scrittura solo admin) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-images', 'review-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "foto: solo admin carica" on storage.objects;
create policy "foto: solo admin carica" on storage.objects
  for insert to authenticated with check (bucket_id = 'review-images' and public.is_admin());

drop policy if exists "foto: solo admin modifica" on storage.objects;
create policy "foto: solo admin modifica" on storage.objects
  for update to authenticated using (bucket_id = 'review-images' and public.is_admin());

drop policy if exists "foto: solo admin elimina" on storage.objects;
create policy "foto: solo admin elimina" on storage.objects
  for delete to authenticated using (bucket_id = 'review-images' and public.is_admin());

-- =====================================================================
-- 4. DOPO aver creato i due utenti (Authentication → Users → Add user),
--    sostituisci le due email qui sotto ed esegui SOLO queste righe.
-- =====================================================================
-- insert into public.admins (user_id, label)
-- select id, 'Enrico' from auth.users where email = 'EMAIL-DI-ENRICO'
-- on conflict (user_id) do nothing;
--
-- insert into public.admins (user_id, label)
-- select id, 'Daniele (gestore)' from auth.users where email = 'EMAIL-DEL-GESTORE'
-- on conflict (user_id) do nothing;
--
-- Controllo: deve restituire esattamente 2 righe.
-- select a.label, u.email from public.admins a join auth.users u on u.id = a.user_id;
