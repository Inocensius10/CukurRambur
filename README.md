# CukurAI — Referensi Potong Rambut Berbasis Analisis Wajah (Prototype)

Aplikasi web (mobile-first) untuk menganalisis bentuk wajah dari selfie **langsung di browser** memakai MediaPipe Face Landmarker, lalu menampilkan referensi potongan rambut dari galeri yang disiapkan admin. Data tersimpan di **Supabase** (Auth, Postgres, Storage) dengan Row Level Security.

**Fitur utama**

- Daftar/masuk (email + password), lupa password, onboarding 3 langkah, edit profil
- Scan wajah lewat kamera depan (dengan panduan oval) atau unggah foto; gambar dikompres ke maks 1080px JPEG 0,85
- Analisis 478 titik wajah: persentase 6 bentuk wajah (total 100%), tipe wajah, skor wajah 0–100, skor simetri & proporsi, level S/A/B/C
- Animasi "AI generate": mesh landmark + garis pemindai + 5 tahap progres, kartu referensi muncul satu per satu (blur → tajam)
- Rekomendasi 6–9 gaya + 2–3 gaya "Kurang Cocok" beserta alasannya, favorit, mode perbandingan (selfie vs referensi), unduh hasil ke PNG
- Riwayat & hapus analisis/foto sendiri
- Panel admin: dashboard statistik, daftar pengguna + detail + foto (signed URL), semua analisis + filter + export CSV, CRUD galeri, **import banyak foto dari nama file**

---

## 1. Prasyarat

- Node.js 20+ (diuji dengan Node 22) dan npm
- Project Supabase **CukurRambut** (organization **Inocensius10**) — sudah ada, tidak perlu membuat baru

## 2. Menyiapkan Supabase

### 2a. Ambil URL & anon key

1. Buka <https://supabase.com/dashboard> → organization **Inocensius10** → project **CukurRambut**.
2. Masuk ke **Project Settings → API** (di versi dashboard terbaru: **Project Settings → Data API** untuk URL dan **API Keys** untuk key).
3. Salin **Project URL** dan **anon public key**.

> ⚠️ Jangan pernah memakai **service_role key** di frontend / file `.env`. Key itu hanya untuk script Node di `.env.local`.

### 2b. Jalankan SQL migrasi

1. Di dashboard project, buka **SQL Editor → New query**.
2. Salin seluruh isi file [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql), tempel, lalu klik **Run**.

Skrip ini **aman dijalankan berulang** dan **tidak menghapus data**: tabel memakai `create table if not exists`, fungsi `create or replace`, policy di-drop lalu dibuat ulang (hanya policy milik aplikasi ini), bucket memakai `on conflict`. Isinya:

- Tabel `profiles`, `analyses`, `hairstyles`, `favorites` + index
- Trigger pembuatan profil otomatis saat user mendaftar (dan pengisian profil untuk user lama)
- Fungsi `is_admin()` (security definer) dan trigger yang **mencegah user biasa mengubah kolom `role`**
- RLS di semua tabel + bucket `selfies` (private) & `hairstyles` (public read, tulis hanya admin) beserta policy storage
- 38 gaya **placeholder** (tanpa foto) jika tabel `hairstyles` masih kosong, agar alur aplikasi langsung bisa dicoba

Alternatif dengan Supabase CLI:

```bash
npx supabase login
npx supabase link --project-ref <project-ref-anda>
npx supabase db push
```

### 2c. Pengaturan Auth (penting)

Di **Authentication**:

- **URL Configuration → Site URL**: `http://localhost:5173` (ganti dengan domain Vercel saat deploy).
- **URL Configuration → Redirect URLs**: tambahkan `http://localhost:5173/**` dan nanti `https://domain-anda.vercel.app/**` (dibutuhkan untuk tautan konfirmasi email & reset password).
- **Sign In / Providers → Email**: untuk prototype disarankan **mematikan "Confirm email"** agar user langsung bisa masuk setelah daftar. Jika tetap aktif, aplikasi menampilkan layar "Cek Email Anda".

## 3. Mengisi `.env`

```bash
cp .env.example .env
```

Isi:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

Dashboard Supabase versi baru menampilkan key dengan format `sb_publishable_…` (menu **API Keys**) — itu sama dengan *anon key* dan bisa langsung dipakai. Spasi atau tanda kutip yang ikut tersalin akan dibersihkan otomatis.

Jika `.env` belum diisi, aplikasi menampilkan layar petunjuk (tidak crash). Setelah mengubah `.env`, hentikan dan jalankan ulang `npm run dev`.

## 4. Menjalankan

```bash
npm install
npm run dev        # buka http://localhost:5173
```

Perintah lain:

| Perintah | Fungsi |
|---|---|
| `npm run build` | Typecheck + build produksi ke `dist/` |
| `npm run preview` | Menjalankan hasil build |
| `npm test` | Unit test (Vitest): analisis wajah, rekomendasi, parser nama file |
| `npm run seed` | Import galeri dari folder `./gallery` (lihat §6) |
| `npm run test:rls` | Uji otomatis RLS user A vs user B (lihat §7) |

> Kamera hanya bisa diakses lewat **HTTPS atau localhost**. Untuk mencoba dari HP di jaringan yang sama (`http://192.168.x.x:5173`), kamera akan diblokir browser — gunakan tombol **Unggah Foto**, atau deploy ke Vercel (HTTPS).

## 5. Menjadikan akun Anda admin

1. Daftar akun lewat aplikasi seperti biasa.
2. Di **SQL Editor**, jalankan (ganti emailnya):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'EMAIL_SAYA');
```

3. Muat ulang aplikasi → menu **Admin** muncul. Perubahan `role` hanya bisa dilakukan dari SQL Editor / service role; user biasa yang mencoba mengubah `role` akan ditolak database.

## 6. Import galeri foto potongan rambut

Pola nama file:

```
{bentukwajah}_{gender}_{nomor}_{nama-gaya}.jpg
oval_male_01_textured-crop.jpg
kotak_female_02_long-layer.jpg
oval-kotak_male_03_side-part.jpg      ← cocok untuk beberapa bentuk wajah
```

- Bentuk wajah (Indonesia/Inggris): `oval`, `bulat`/`round`, `kotak`/`square`, `hati`/`heart`, `lonjong`/`oblong`, `diamond`
- Gender: `male`/`female`/`unisex` (juga diterima: `pria`, `laki-laki`, `wanita`, `perempuan`)
- Nomor boleh dihilangkan; `textured-crop` otomatis menjadi **"Textured Crop"**
- Format: JPG, PNG, atau WEBP (maks 10 MB per file)

### Cara A — lewat panel admin (disarankan)

`/admin/hairstyles` → **Import dari nama file** → pilih/seret banyak foto → periksa & edit tabel pratinjau (nama, bentuk wajah, gender, tag, deskripsi) → **Simpan semua**. Foto dikompres lalu diunggah ke bucket `hairstyles` dan dimasukkan ke tabel. Baris yang belum lengkap (mis. nama file tidak sesuai pola) ditandai kuning dan dilewati sampai Anda melengkapinya.

### Cara B — script sekali jalan

1. Taruh foto di folder `./gallery` (isi folder ini tidak di-commit).
2. Buat `.env.local` dari `.env.local.example` dan isi `SUPABASE_SERVICE_ROLE_KEY` (dari Project Settings → API). **Jangan di-commit.**
3. Cek dulu hasil parsing, lalu jalankan:

```bash
npm run seed -- --dry-run
npm run seed                 # atau: npm run seed -- ./folder-lain
```

File yang sudah pernah diimpor otomatis dilewati.

### Daftar nama file untuk 38 gaya bawaan

Lihat [`docs/DAFTAR_GALERI.md`](docs/DAFTAR_GALERI.md) — berisi nama file persis untuk setiap gaya. Foto yang nama & gendernya sama dengan gaya yang sudah ada akan **mengisi foto gaya tersebut** (deskripsi, tag, jenis rambut tetap terpakai), bukan membuat gaya baru. Di dialog import, tiap baris menampilkan *Mengisi foto "…"*, *Foto tambahan untuk "…"*, atau *Gaya baru*.

### Placeholder

Selama galeri asli belum ada, 38 gaya placeholder (ilustrasi otomatis bertuliskan "contoh placeholder") dipakai agar alur aplikasi bisa dicoba. Setelah galeri asli diimpor, klik **Hapus placeholder** di `/admin/hairstyles`.

Tag gaya (formal/kasual/trendi), jenis rambut, dan tingkat perawatan bisa dilengkapi lewat tombol **Edit** di setiap gaya — data ini membuat rekomendasi lebih tepat.

## 7. Keamanan & uji RLS

- Semua tabel memakai RLS; user hanya bisa membaca/mengubah datanya sendiri, admin bisa membaca semua.
- Foto selfie disimpan di bucket private `selfies/{user_id}/{timestamp}.jpg` dan ditampilkan memakai **signed URL berlaku 1 jam**.
- Deteksi wajah berjalan di browser; yang dikirim ke Supabase hanya foto (setelah persetujuan) dan angka hasil analisis.
- User bisa menghapus satu analisis (beserta fotonya) atau semua riwayat & foto di halaman **Profil**.

Uji otomatis bahwa user A tidak bisa membaca data/foto user B:

```bash
# butuh .env (URL + anon key) dan .env.local (service role key)
npm run test:rls
```

Script membuat 2 user uji sementara, menjalankan 13 pengecekan (baca/tulis/hapus data & foto milik user lain, eskalasi role, tulis ke galeri), lalu menghapus user uji tersebut.

## 8. Deploy ke Vercel

1. Push proyek ke GitHub (file `.env` & `.env.local` sudah di-ignore).
2. Di Vercel: **Add New → Project** → pilih repo. Framework preset **Vite** terdeteksi otomatis (build `npm run build`, output `dist`).
3. Tambahkan Environment Variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di **Project → Settings → Environment Variables** (bukan *Team Environment Variables*). Pilih tipe **Config** (nilainya publik, jadi tidak perlu *Secret*) dan centang Production, Preview, Development. Peringatan kuning di `VITE_SUPABASE_ANON_KEY` boleh diabaikan — key ini memang dirancang untuk terlihat di browser. Env variable baru berlaku setelah **Redeploy** atau push commit baru.
4. Deploy. File `vercel.json` sudah mengatur rewrite agar rute React Router (mis. `/result/...`) tidak 404 saat di-refresh.
5. Tambahkan domain Vercel ke **Site URL** & **Redirect URLs** Supabase (§2c).

---

## Struktur proyek

```
src/
  admin/        Halaman admin (dashboard, pengguna, analisis, galeri, import nama file)
  components/   Komponen UI (kartu gaya, donat, gauge, mesh overlay, guard rute, layout)
  hooks/        useAuth (sesi + profil), useFavorites, useToast, useSignedUrl
  lib/
    faceAnalysis.ts   Perhitungan rasio → persen bentuk wajah, skor, level, validasi pose
    faceDetector.ts   Loader MediaPipe Face Landmarker (CPU, IMAGE mode)
    recommend.ts      Logika rekomendasi & "kurang cocok"
    filenameParser.ts Parser nama file galeri (dipakai UI admin & script seed)
    supabase.ts       Client Supabase, signed URL, pesan error ramah
  pages/        Halaman publik & user
scripts/        seed-hairstyles.ts, test-rls.ts
supabase/migrations/001_init.sql
```

## Cara kerja analisis wajah

Landmark MediaPipe (478 titik) dikalikan ukuran gambar, lalu:

1. **Rasio**: `R1 = tinggi/lebarPipi`, `R2 = lebarDahi/lebarPipi`, `R3 = lebarRahang/lebarPipi`, `R4 = lebarDagu/lebarRahang` (titik 10↔152, 54↔284, 234↔454, 172↔397, 148↔377).
2. **Jarak Euclidean berbobot** ke profil ideal tiap bentuk → **softmax** `exp(-k·jarak)` → dinormalisasi jadi persen bulat dengan total tepat 100.
3. **Simetri**: jarak pasangan titik kiri/kanan ke garis tengah (10→152); bias akibat wajah sedikit menoleh dikompensasi dengan median.
4. **Proporsi**: kedekatan R1 dengan 1,5 + keseimbangan tiga bagian wajah.
5. **Skor wajah** = 0,5 × simetri + 0,5 × proporsi, dibatasi 60–98. **Level**: ≥90 S, 80–89 A, 70–79 B, <70 C.
6. **Validasi**: tidak ada wajah, lebih dari 1 wajah, wajah menoleh (posisi hidung), kepala miring (garis mata), atau wajah terlalu kecil → pengguna diminta mengulang foto.

Semua konstanta (profil ideal, bobot, `SOFTMAX_K`, batas level, batas pose, kalibrasi) ada di bagian atas `src/lib/faceAnalysis.ts` dan mudah diubah.

## Asumsi & keputusan

- **Kalibrasi landmark**: diukur dari *canonical face model* MediaPipe ("wajah rata-rata"). Titik 10 berada di dahi atas, bukan garis rambut, sehingga tinggi wajah dikalikan **1,2** untuk memperkirakan garis rambut. Rasio dahi & rahang versi landmark juga lebih kecil dari angka antropometri, sehingga profil R2/R3 digeser (mis. Oval R2 0,82 bukan 0,90). Dengan kalibrasi ini wajah rata-rata terbaca ±54% Oval. Profil R1 tetap mengikuti spesifikasi (Oval 1,45, Bulat 1,15, dst.). Ditambahkan R4 (dagu/rahang) berbobot kecil.
- **Kolom tambahan `profiles.email`** (disalin otomatis oleh trigger) agar admin bisa mencari pengguna berdasarkan email.
- Field rambut (jenis, ketebalan, panjang, minimal satu gaya) dibuat **wajib** di onboarding karena dipakai untuk menyaring rekomendasi. No. WhatsApp opsional.
- Pekerjaan "Lainnya" disimpan sebagai `Lainnya: <isian>`.
- Persentase "Kecocokan" di kartu dihitung dari skor rekomendasi lalu dipetakan ke rentang 86–98% (bersifat simulasi).
- Foto dari kamera depan dicerminkan (sama seperti yang terlihat di layar) dan dipotong 4:5.
- Model & WASM MediaPipe dimuat dari CDN (jsDelivr & Google Storage) saat pertama kali scan, lalu di-cache browser. Versi WASM otomatis disamakan dengan paket npm yang terpasang.
- Placeholder galeri dibuat di SQL (dengan `image_path = NULL`) agar `recommended_ids` & favorit tetap memakai UUID asli.

## Troubleshooting

| Masalah | Solusi |
|---|---|
| Layar "Supabase belum dikonfigurasi" | Isi `.env` lalu restart `npm run dev` |
| "Tabel database belum dibuat" / "Bucket not found" | Jalankan `001_init.sql` di SQL Editor |
| Daftar berhasil tapi tidak bisa masuk | Konfirmasi email aktif → klik tautan di email, atau matikan "Confirm email" (§2c) |
| Kamera tidak bisa dibuka | Harus HTTPS/localhost dan izin kamera diberikan; gunakan **Unggah Foto** |
| "Gagal memuat model analisis wajah" | Butuh internet saat pertama kali (unduh ±4 MB); coba lagi |
| "Wajah terlalu menoleh/miring" | Hadapkan wajah lurus, kepala tegak, cahaya merata |
| Menu Admin tidak muncul | Jalankan SQL di §5 lalu muat ulang halaman |
| Tautan reset password gagal | Tambahkan URL aplikasi ke Redirect URLs Supabase (§2c) |

> Hasil analisis bersifat simulasi dan hanya sebagai referensi gaya.
