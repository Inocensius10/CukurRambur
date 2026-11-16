/**
 * Kalibrasi rumus analisis wajah v2 dari data nyata.
 *
 *   1. Panel admin → Analisis → "Export data kalibrasi" (CSV raw_metrics hasil v2)
 *   2. npm run calibrate -- ./cukurai-kalibrasi-v2-2026-11-16.csv
 *
 * Mencetak usulan μ/σ (R1–R5), A_med, σ rasio proporsi, sebaran level saat ini
 * vs usulan, dan ambang level baru agar mendekati target sebaran.
 * Script HANYA MENCETAK — tidak menimpa src/lib/faceConfig.ts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { csvRowToCore, parseCsv } from '../src/lib/calibration'
import { median, scoreMetrics, stdDev, type CoreMetrics } from '../src/lib/faceAnalysis'
import { FACE_CONFIG, type FaceConfig, type LevelV2, type ProportionKey, type RatioKey } from '../src/lib/faceConfig'

const file = process.argv[2]
if (!file) {
  console.error('Pemakaian: npm run calibrate -- <file-kalibrasi.csv>')
  process.exit(1)
}

const rows = parseCsv(readFileSync(resolve(file), 'utf8'))
const cores = rows.map(csvRowToCore).filter((c): c is CoreMetrics => c !== null)
console.log(`\n📄 ${resolve(file)}\n   ${rows.length} baris, ${cores.length} valid untuk kalibrasi`)
if (cores.length < 30) console.warn(`⚠️  Data masih sedikit (${cores.length}). Disarankan ≥ 200 wajah berbeda agar usulan stabil.`)
if (cores.length === 0) process.exit(1)

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const quantile = (v: number[], q: number) => {
  const s = v.slice().sort((a, b) => a - b)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo)
}
const f = (n: number, d = 4) => n.toFixed(d)

// ---------------------------------------------------------------------------
// 1. μ & σ R1–R5
// ---------------------------------------------------------------------------
console.log('\n── 1. Populasi rasio (μ, σ) ─────────────────────────────')
console.log('   rasio   μ sekarang   μ usulan    σ sekarang   σ usulan')
const population = {} as FaceConfig['population']
for (const k of ['R1', 'R2', 'R3', 'R4', 'R5'] as RatioKey[]) {
  const v = cores.map((c) => c.ratios[k])
  const cur = FACE_CONFIG.population[k]
  population[k] = { mu: Number(f(mean(v))), sigma: Number(f(Math.max(stdDev(v), 1e-4))) }
  console.log(`   ${k}      ${f(cur.mu).padStart(9)}   ${f(population[k].mu).padStart(9)}   ${f(cur.sigma).padStart(9)}   ${f(population[k].sigma).padStart(9)}`)
}

// ---------------------------------------------------------------------------
// 2. A_med
// ---------------------------------------------------------------------------
// A_med per sumber: foto tunggal (upload) lebih bergoyang daripada 15 frame kamera yang digabung
const medFor = (src: 'camera' | 'upload') => {
  const v = cores.filter((c) => (c.source ?? 'upload') === src).map((c) => c.aSymmetry)
  return v.length ? Number(f(median(v), 5)) : FACE_CONFIG.symmetry.aMedian[src]
}
const aMedian = { camera: medFor('camera'), upload: medFor('upload') }
const nSrc = (src: string) => cores.filter((c) => (c.source ?? 'upload') === src).length
console.log('\n── 2. Simetri (A_med per sumber) ─────────────────────────')
console.log(`   kamera (${nSrc('camera')} data): ${FACE_CONFIG.symmetry.aMedian.camera}  →  usulan ${aMedian.camera}`)
console.log(`   upload (${nSrc('upload')} data): ${FACE_CONFIG.symmetry.aMedian.upload}  →  usulan ${aMedian.upload}`)

// ---------------------------------------------------------------------------
// 3. σ rasio proporsi
// ---------------------------------------------------------------------------
console.log('\n── 3. Rasio proporsi ─────────────────────────────────────')
// σ usulan = akar rata-rata kuadrat jarak ke IDEAL (bukan simpangan baku biasa).
// Alasannya: skor proporsi mengukur jarak dari ideal. Bila rata-rata populasi tidak tepat
// di ideal, σ biasa akan terlalu sempit dan membuat hampir semua orang mendapat skor ~0.
// Dengan RMS ke ideal, wajah "tipikal" mendapat ±60 per rasio — konsisten dengan simetri
// (A median → 60).
console.log('   kode  ideal    rata-rata data   simpangan baku   σ sekarang   σ usulan (RMS ke ideal)')
const proportions = JSON.parse(JSON.stringify(FACE_CONFIG.proportions)) as FaceConfig['proportions']
for (const k of ['P1', 'P2', 'P3', 'P4', 'P5'] as ProportionKey[]) {
  const v = cores.map((c) => c.proportions[k])
  const spec = FACE_CONFIG.proportions[k]
  const ideal = spec.ideal as number
  const rms = Number(f(Math.max(Math.sqrt(mean(v.map((x) => (x - ideal) ** 2))), 1e-4)))
  proportions[k] = { ...spec, sigma: rms }
  console.log(
    `   ${k}    ${String(ideal).padEnd(6)}   ${f(mean(v)).padStart(9)}        ${f(stdDev(v)).padStart(9)}       ${String(spec.sigma).padStart(6)}       ${f(rms)}`,
  )
}
console.log('   (P6 memakai μ/σ R1.) Ideal tidak diubah otomatis; untuk P3–P5 (titik MediaPipe bias)\n   ideal = rata-rata data — perbarui manual bila rata-rata bergeser jauh.')

// ---------------------------------------------------------------------------
// 4. Sebaran level & ambang
// ---------------------------------------------------------------------------
const proposed: FaceConfig = { ...FACE_CONFIG, population, symmetry: { ...FACE_CONFIG.symmetry, aMedian }, proportions }
const LEVEL_ORDER: LevelV2[] = ['Sempurna', 'S', 'A', 'B', 'C', 'D']
const distribution = (cfg: FaceConfig) => {
  const counts = Object.fromEntries(LEVEL_ORDER.map((l) => [l, 0])) as Record<LevelV2, number>
  const scores: number[] = []
  for (const c of cores) {
    const s = scoreMetrics(c, cfg)
    counts[s.level]++
    scores.push(s.balanceScore)
  }
  return { counts, scores }
}
const pct = (n: number) => `${((n / cores.length) * 100).toFixed(1)}%`
const current = distribution(FACE_CONFIG)
const next = distribution(proposed)
const T = FACE_CONFIG.targetLevelDistribution
const group = (c: Record<LevelV2, number>) => ({ SPlus: c.Sempurna + c.S, A: c.A, B: c.B, C: c.C, D: c.D })

console.log('\n── 4. Sebaran level ──────────────────────────────────────')
console.log('   level    target   config sekarang   dengan μ/σ/A_med usulan')
const gc = group(current.counts)
const gn = group(next.counts)
for (const k of ['SPlus', 'A', 'B', 'C', 'D'] as const) {
  console.log(`   ${(k === 'SPlus' ? 'S ke atas' : k).padEnd(9)} ${`${(T[k] * 100).toFixed(0)}%`.padStart(5)}   ${pct(gc[k]).padStart(12)}      ${pct(gn[k]).padStart(12)}`)
}

// Ambang usulan dari kuantil skor (dengan parameter usulan)
const cum = { S: 1 - T.SPlus, A: 1 - T.SPlus - T.A, B: T.D + T.C, C: T.D }
const thresholds = {
  S: Math.round(quantile(next.scores, cum.S)),
  A: Math.round(quantile(next.scores, cum.A)),
  B: Math.round(quantile(next.scores, cum.B)),
  C: Math.round(quantile(next.scores, cum.C)),
}
const off = (['SPlus', 'A', 'B', 'C', 'D'] as const).some((k) => Math.abs(gn[k] / cores.length - T[k]) > 0.05)
console.log(
  off
    ? `\n   Sebaran meleset > 5 poin dari target → usulan ambang level: S ≥ ${thresholds.S}, A ≥ ${thresholds.A}, B ≥ ${thresholds.B}, C ≥ ${thresholds.C}`
    : '\n   Sebaran sudah dekat target (selisih ≤ 5 poin) — ambang level tidak perlu diubah.',
)

// ---------------------------------------------------------------------------
// 5. Potongan siap salin
// ---------------------------------------------------------------------------
console.log('\n── 5. Usulan untuk src/lib/faceConfig.ts (salin manual bila setuju) ──')
console.log('  population: {')
for (const k of ['R1', 'R2', 'R3', 'R4', 'R5'] as RatioKey[]) console.log(`    ${k}: { mu: ${population[k].mu}, sigma: ${population[k].sigma} },`)
console.log('  },')
console.log(`  symmetry: { aMedian: { camera: ${aMedian.camera}, upload: ${aMedian.upload} }, k: Math.log(100 / 60) },`)
for (const k of ['P1', 'P2', 'P3', 'P4', 'P5'] as ProportionKey[]) console.log(`  // proportions.${k}.sigma: ${proportions[k].sigma}`)
if (off) console.log(`  levels: { ...FACE_CONFIG.levels, S: ${thresholds.S}, A: ${thresholds.A}, B: ${thresholds.B}, C: ${thresholds.C} },`)
// ---------------------------------------------------------------------------
// 6. Hasil per scan dengan config SAAT INI (untuk dicocokkan dengan wajah sebenarnya)
// ---------------------------------------------------------------------------
console.log('\n── 6. Hasil per scan dengan faceConfig.ts saat ini ──────')
const wib = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}
rows.forEach((r) => {
  const c = csvRowToCore(r)
  if (!c) return
  const sc = scoreMetrics(c, FACE_CONFIG)
  const top = sc.ranked.slice(0, 2).map((k) => `${k} ${sc.percentages[k]}%`).join(', ')
  console.log(`   ${wib(r.created_at).padEnd(14)} ${(r.source ?? '').padEnd(6)} ${top.padEnd(26)} simetri ${String(Math.round(sc.symmetry)).padStart(3)} · proporsi ${String(Math.round(sc.proportion)).padStart(3)} · skor ${String(Math.round(sc.balanceScore)).padStart(3)} ${sc.level}`)
})
console.log('\nSetelah mengubah faceConfig.ts: jalankan `npm test`, lalu pertimbangkan menaikkan ALGORITHM_VERSION.\n')
