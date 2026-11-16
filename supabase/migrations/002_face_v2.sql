-- =====================================================================
-- CukurAI — 002_face_v2.sql  (rumus analisis wajah v2 "Jujur & Terkalibrasi")
-- Jalankan di Supabase → SQL Editor SETELAH 001_init.sql.
--
-- Aman & idempoten:
--   * Hanya MENAMBAH kolom nullable; baris lama tidak diubah (anggap v1).
--   * Memperluas daftar level yang diizinkan (Sempurna & D); level lama tetap valid.
-- =====================================================================

alter table public.analyses add column if not exists algorithm_version text;
alter table public.analyses add column if not exists raw_metrics jsonb;
alter table public.analyses add column if not exists confidence text;

-- Batasi nilai keyakinan (nullable untuk baris lama)
alter table public.analyses drop constraint if exists analyses_confidence_check;
alter table public.analyses add constraint analyses_confidence_check
  check (confidence is null or confidence in ('tinggi', 'sedang', 'rendah'));

-- Level v2: Sempurna, S, A, B, C, D  (v1 hanya S/A/B/C — tetap valid)
alter table public.analyses drop constraint if exists analyses_level_check;
alter table public.analyses add constraint analyses_level_check
  check (level is null or level in ('Sempurna', 'S', 'A', 'B', 'C', 'D'));

create index if not exists analyses_algorithm_version_idx on public.analyses (algorithm_version);

comment on column public.analyses.algorithm_version is 'Versi rumus analisis (null = v1)';
comment on column public.analyses.raw_metrics is 'Metrik mentah v2 (R1–R5, z-score, A_symmetry, proporsi, pose, frame) untuk kalibrasi';
comment on column public.analyses.confidence is 'Keyakinan bentuk wajah: tinggi/sedang/rendah';
