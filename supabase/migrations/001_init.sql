-- =====================================================================
-- CukurAI — 001_init.sql
-- Jalankan di Supabase Dashboard → SQL Editor (project "CukurRambut"),
-- atau via `supabase db push`.
--
-- Skrip ini IDEMPOTEN: aman dijalankan berulang kali.
--   * Tabel memakai CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS
--   * Fungsi memakai CREATE OR REPLACE
--   * Policy di-drop lalu dibuat ulang (hanya policy milik aplikasi ini,
--     data TIDAK dihapus)
--   * Bucket memakai ON CONFLICT
-- =====================================================================

-- gen_random_uuid() sudah bawaan Postgres 13+ (Supabase memakai PG15+), tidak perlu ekstensi.

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  email             text,
  full_name         text,
  age               int  check (age is null or (age between 10 and 80)),
  gender            text check (gender is null or gender in ('male','female')),
  occupation        text,
  hair_type         text check (hair_type is null or hair_type in ('straight','wavy','curly','coily')),
  hair_thickness    text check (hair_thickness is null or hair_thickness in ('thin','medium','thick')),
  hair_length       text check (hair_length is null or hair_length in ('short','medium','long')),
  style_preferences text[] not null default '{}',
  phone             text,
  consent           boolean not null default false,
  role              text not null default 'user' check (role in ('user','admin')),
  onboarded         boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
-- Kolom tambahan (jika tabel profiles sudah ada sebelumnya tanpa kolom ini)
alter table public.profiles add column if not exists email text;

create table if not exists public.hairstyles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  face_shapes text[] not null default '{}',
  gender      text not null default 'unisex' check (gender in ('male','female','unisex')),
  hair_types  text[],            -- NULL = cocok untuk semua jenis rambut
  style_tags  text[] not null default '{}',
  maintenance text check (maintenance is null or maintenance in ('rendah','sedang','tinggi')),
  image_path  text,              -- NULL = placeholder (belum ada foto)
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.analyses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  photo_path       text,
  face_shape       text not null,
  shape_scores     jsonb not null default '{}'::jsonb,
  face_score       int check (face_score between 0 and 100),
  symmetry_score   int check (symmetry_score between 0 and 100),
  proportion_score int check (proportion_score between 0 and 100),
  level            text check (level in ('S','A','B','C')),
  measurements     jsonb not null default '{}'::jsonb,
  recommended_ids  uuid[] not null default '{}',
  created_at       timestamptz not null default now()
);

create table if not exists public.favorites (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  hairstyle_id uuid not null references public.hairstyles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, hairstyle_id)
);

create index if not exists analyses_user_id_idx    on public.analyses (user_id, created_at desc);
create index if not exists analyses_created_at_idx on public.analyses (created_at desc);
create index if not exists hairstyles_active_idx   on public.hairstyles (is_active);
create index if not exists favorites_user_idx      on public.favorites (user_id);

-- ---------------------------------------------------------------------
-- 2. FUNGSI & TRIGGER
-- ---------------------------------------------------------------------

-- is_admin(): security definer agar bisa dipakai di policy tanpa rekursi RLS
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- Buat baris profiles otomatis saat user baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', null))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Isi profiles untuk user yang sudah ada sebelum migrasi ini dijalankan
insert into public.profiles (id, email)
select u.id, u.email from auth.users u
on conflict (id) do nothing;
update public.profiles p set email = u.email
from auth.users u where u.id = p.id and p.email is null;

-- updated_at otomatis
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cegah user biasa mengubah kolom role (dan email/id).
-- auth.uid() NULL berarti dijalankan dari SQL Editor / service_role → diizinkan.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Tidak diizinkan mengubah role' using errcode = '42501';
    end if;
    new.id    := old.id;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles   enable row level security;
alter table public.analyses   enable row level security;
alter table public.hairstyles enable row level security;
alter table public.favorites  enable row level security;

-- profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'user');

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- analyses
drop policy if exists "analyses_select_own_or_admin" on public.analyses;
create policy "analyses_select_own_or_admin" on public.analyses
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "analyses_insert_own" on public.analyses;
create policy "analyses_insert_own" on public.analyses
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "analyses_update_own" on public.analyses;
create policy "analyses_update_own" on public.analyses
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "analyses_delete_own" on public.analyses;
create policy "analyses_delete_own" on public.analyses
  for delete to authenticated
  using (user_id = auth.uid());

-- favorites
drop policy if exists "favorites_select_own_or_admin" on public.favorites;
create policy "favorites_select_own_or_admin" on public.favorites
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "favorites_insert_own" on public.favorites;
create policy "favorites_insert_own" on public.favorites
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "favorites_delete_own" on public.favorites;
create policy "favorites_delete_own" on public.favorites
  for delete to authenticated
  using (user_id = auth.uid());

-- hairstyles
drop policy if exists "hairstyles_select_active_or_admin" on public.hairstyles;
create policy "hairstyles_select_active_or_admin" on public.hairstyles
  for select to authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "hairstyles_admin_insert" on public.hairstyles;
create policy "hairstyles_admin_insert" on public.hairstyles
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "hairstyles_admin_update" on public.hairstyles;
create policy "hairstyles_admin_update" on public.hairstyles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "hairstyles_admin_delete" on public.hairstyles;
create policy "hairstyles_admin_delete" on public.hairstyles
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 4. STORAGE BUCKETS & POLICY
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('selfies', 'selfies', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hairstyles', 'hairstyles', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true;

-- selfies (private): user hanya folder {auth.uid()}/..., admin bisa baca semua
drop policy if exists "selfies_select_own_or_admin" on storage.objects;
create policy "selfies_select_own_or_admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'selfies'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "selfies_insert_own" on storage.objects;
create policy "selfies_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'selfies'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "selfies_update_own" on storage.objects;
create policy "selfies_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "selfies_delete_own" on storage.objects;
create policy "selfies_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);

-- hairstyles (public read): tulis hanya admin
drop policy if exists "hairstyles_public_read" on storage.objects;
create policy "hairstyles_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'hairstyles');

drop policy if exists "hairstyles_admin_insert" on storage.objects;
create policy "hairstyles_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'hairstyles' and public.is_admin());

drop policy if exists "hairstyles_admin_update" on storage.objects;
create policy "hairstyles_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'hairstyles' and public.is_admin())
  with check (bucket_id = 'hairstyles' and public.is_admin());

drop policy if exists "hairstyles_admin_delete" on storage.objects;
create policy "hairstyles_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'hairstyles' and public.is_admin());

-- ---------------------------------------------------------------------
-- 5. DATA CONTOH (PLACEHOLDER)
-- Hanya diisi jika tabel hairstyles masih KOSONG. Baris placeholder
-- punya image_path = NULL; aplikasi menampilkan ilustrasi pengganti.
-- Admin bisa menghapusnya sekaligus lewat tombol "Hapus placeholder"
-- di /admin/hairstyles setelah galeri asli diimpor.
-- ---------------------------------------------------------------------

insert into public.hairstyles (name, description, face_shapes, gender, hair_types, style_tags, maintenance)
select * from (values
  -- ===== PRIA =====
  ('Textured Crop', 'Atas bertekstur dengan sisi pendek; menyamarkan rahang tegas dan menambah dimensi.', array['oval','square','diamond','heart'], 'male', null::text[], array['kasual','trendi'], 'rendah'),
  ('Side Part Klasik', 'Belahan samping rapi yang menyeimbangkan proporsi wajah — aman untuk kantor.', array['oval','round','square','oblong','heart'], 'male', array['straight','wavy'], array['formal'], 'sedang'),
  ('Pompadour', 'Volume tinggi di depan memberi ilusi wajah lebih panjang.', array['round','oval','square'], 'male', array['straight','wavy'], array['formal','trendi'], 'tinggi'),
  ('Quiff Modern', 'Jambul bertekstur yang menambah tinggi dan mempertegas garis wajah.', array['round','square','oval'], 'male', array['straight','wavy'], array['trendi','kasual'], 'sedang'),
  ('Undercut', 'Kontras sisi tipis dan atas panjang; membuat wajah bulat tampak lebih ramping.', array['round','oval','square'], 'male', null::text[], array['trendi'], 'sedang'),
  ('Buzz Cut', 'Sangat pendek dan praktis; menonjolkan struktur wajah yang proporsional.', array['oval','square'], 'male', null::text[], array['kasual'], 'rendah'),
  ('Crew Cut', 'Pendek rapi dengan atas sedikit lebih panjang — bersih dan profesional.', array['oval','square','oblong'], 'male', null::text[], array['formal','kasual'], 'rendah'),
  ('French Crop', 'Poni pendek lurus ke depan memperpendek wajah panjang dan menutup dahi lebar.', array['oblong','heart','diamond','oval'], 'male', array['straight','wavy'], array['kasual','trendi'], 'rendah'),
  ('Slick Back', 'Disisir ke belakang dengan kilap; elegan untuk wajah berstruktur tegas.', array['oval','square','diamond'], 'male', array['straight','wavy'], array['formal'], 'sedang'),
  ('Two Block Korea', 'Poni lembut menutupi dahi dengan sisi pendek; melembutkan dahi lebar.', array['heart','diamond','oblong','oval'], 'male', array['straight','wavy'], array['trendi','kasual'], 'sedang'),
  ('Faux Hawk', 'Puncak di tengah menambah tinggi visual untuk wajah bulat.', array['round','oval','square'], 'male', null::text[], array['trendi'], 'sedang'),
  ('Taper Fade', 'Gradasi halus di sisi; serbaguna dan selalu terlihat rapi.', array['oval','round','square','oblong','heart','diamond'], 'male', null::text[], array['formal','kasual'], 'sedang'),
  ('Comma Hair', 'Poni melengkung seperti koma — lembut dan menyeimbangkan wajah hati & diamond.', array['heart','diamond','oval'], 'male', array['straight','wavy'], array['trendi'], 'sedang'),
  ('Medium Flow', 'Rambut sedang mengalir ke belakang; menambah lebar di sisi wajah sempit.', array['oblong','diamond','heart','oval'], 'male', array['wavy','curly'], array['kasual','trendi'], 'sedang'),
  ('Curtain Hair', 'Belah tengah bergaya curtain; membingkai wajah dan memperlebar dahi sempit.', array['oval','oblong','diamond','heart'], 'male', array['straight','wavy'], array['trendi','kasual'], 'sedang'),
  ('Ivy League', 'Versi panjang crew cut dengan belahan samping — rapi untuk acara formal.', array['oval','square','oblong','round'], 'male', array['straight','wavy'], array['formal'], 'rendah'),
  ('Messy Fringe', 'Poni acak bertekstur yang memperpendek wajah dan memberi kesan santai.', array['oblong','heart','diamond','oval'], 'male', null::text[], array['kasual','trendi'], 'rendah'),
  ('Curly Top Fade', 'Atas ikal bervolume dengan fade di sisi; menonjolkan tekstur alami.', array['round','oval','square','oblong'], 'male', array['curly','coily'], array['trendi','kasual'], 'sedang'),
  -- ===== WANITA =====
  ('Long Layers', 'Lapisan panjang bergerak yang melembutkan sudut dan memanjangkan wajah.', array['round','square','oval','diamond'], 'female', null::text[], array['kasual','formal'], 'sedang'),
  ('Bob Klasik', 'Bob sebatas dagu yang menambah lebar di bagian bawah wajah.', array['oval','heart','oblong','diamond'], 'female', array['straight','wavy'], array['formal','trendi'], 'sedang'),
  ('Lob (Long Bob)', 'Bob panjang sebahu; memanjangkan wajah bulat dan serbaguna.', array['round','oval','square','heart'], 'female', null::text[], array['formal','kasual'], 'rendah'),
  ('Pixie Cut', 'Sangat pendek dengan volume atas; menonjolkan mata & tulang pipi.', array['oval','heart','diamond'], 'female', array['straight','wavy'], array['trendi'], 'sedang'),
  ('Shag Modern', 'Lapisan acak bertekstur yang memecah garis rahang tegas.', array['square','oval','oblong','diamond'], 'female', array['wavy','curly'], array['trendi','kasual'], 'sedang'),
  ('Curtain Bangs', 'Poni belah tengah membingkai wajah dan memperpendek wajah panjang.', array['oblong','square','heart','oval','diamond'], 'female', null::text[], array['trendi','kasual'], 'sedang'),
  ('Wolf Cut', 'Perpaduan shag & mullet; volume di atas dan sisi yang tegas.', array['oval','oblong','heart'], 'female', array['straight','wavy'], array['trendi'], 'sedang'),
  ('Side-Swept Bangs', 'Poni menyamping menciptakan garis diagonal yang merampingkan wajah.', array['round','square','heart','diamond','oval'], 'female', null::text[], array['formal','kasual'], 'rendah'),
  ('Beach Waves', 'Gelombang lembut menambah lebar di sisi untuk wajah panjang.', array['oblong','square','oval','diamond'], 'female', null::text[], array['kasual'], 'sedang'),
  ('Blunt Bob', 'Potongan rata tegas yang memberi kesan wajah lebih pendek.', array['oblong','oval','heart'], 'female', array['straight'], array['trendi','formal'], 'sedang'),
  ('Asymmetric Bob', 'Satu sisi lebih panjang menciptakan garis vertikal yang merampingkan.', array['round','square','oval'], 'female', array['straight','wavy'], array['trendi'], 'sedang'),
  ('Hime Cut', 'Potongan ala Jepang dengan sisi sejajar pipi; menambah lebar wajah panjang.', array['oblong','oval','diamond'], 'female', array['straight'], array['trendi'], 'tinggi'),
  ('Wispy Bangs', 'Poni tipis transparan yang melembutkan dahi lebar.', array['heart','oblong','diamond','oval'], 'female', array['straight','wavy'], array['kasual','trendi'], 'sedang'),
  ('Butterfly Cut', 'Lapisan pendek di depan membingkai wajah, panjang di belakang.', array['round','square','oval','diamond'], 'female', array['straight','wavy'], array['trendi'], 'sedang'),
  ('Shoulder Layers', 'Sebahu berlapis dengan ujung mengembang menyeimbangkan dagu runcing.', array['heart','diamond','oval','oblong'], 'female', null::text[], array['formal','kasual'], 'rendah'),
  ('Sleek Straight Long', 'Panjang lurus berkilau yang memanjangkan wajah bulat.', array['round','oval','square'], 'female', array['straight'], array['formal'], 'sedang'),
  ('Soft Curls Medium', 'Ikal sedang bervolume di sisi; menyeimbangkan wajah panjang & rahang tegas.', array['oblong','square','heart','oval'], 'female', array['wavy','curly','coily'], array['kasual','trendi'], 'sedang'),
  ('Chin-Length Bob', 'Bob sedagu dengan volume bawah, mengisi area rahang yang sempit.', array['heart','diamond','oblong'], 'female', array['straight','wavy'], array['formal','trendi'], 'sedang'),
  -- ===== UNISEX =====
  ('Natural Curls', 'Membiarkan ikal alami dengan bentuk rapi; cocok untuk banyak bentuk wajah.', array['oval','oblong','square','diamond','heart'], 'unisex', array['curly','coily'], array['kasual','trendi'], 'sedang'),
  ('Mullet Modern', 'Pendek di depan, panjang di belakang; memberi karakter kuat.', array['oval','heart','oblong'], 'unisex', null::text[], array['trendi'], 'sedang')
) as v(name, description, face_shapes, gender, hair_types, style_tags, maintenance)
where not exists (select 1 from public.hairstyles);

-- ---------------------------------------------------------------------
-- 6. JADIKAN AKUN ANDA ADMIN (jalankan terpisah setelah daftar di app)
-- ---------------------------------------------------------------------
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = 'EMAIL_SAYA');
