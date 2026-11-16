/**
 * Format CSV data kalibrasi (dipakai tombol "Export data kalibrasi" di admin
 * dan scripts/calibrate.ts). Hanya hasil dengan ALGORITHM_VERSION saat ini yang diekspor.
 */
import type { CoreMetrics, RawMetrics } from './faceAnalysis'
import { ALGORITHM_VERSION, type ProportionKey } from './faceConfig'

export const CALIBRATION_COLUMNS = [
  'id',
  'created_at',
  'algorithm_version',
  'source',
  'frame_count',
  'valid_frames',
  'R1', 'R2', 'R3', 'R4', 'R5',
  'z1', 'z2', 'z3', 'z4', 'z5',
  'A_symmetry',
  'P1', 'P2', 'P3', 'P4', 'P5', 'P6',
  'yaw', 'pitch', 'roll',
  'distance_cm',
  'frame_std_R1',
  'frame_std_balance',
  'face_shape',
  'confidence',
  'symmetry_score',
  'proportion_score',
  'balance_score',
  'level',
] as const // prettier-ignore

export interface CalibrationSourceRow {
  id: string
  created_at: string
  algorithm_version?: string | null
  face_shape: string
  confidence?: string | null
  symmetry_score: number
  proportion_score: number
  face_score: number
  level: string
  raw_metrics?: RawMetrics | null
}

export function toCalibrationRow(r: CalibrationSourceRow): Record<string, unknown> | null {
  const m = r.raw_metrics
  // Hanya versi rumus saat ini: data v2 awal (tanpa koreksi perspektif) akan membiaskan kalibrasi
  if (!m || r.algorithm_version !== ALGORITHM_VERSION) return null
  return {
    id: r.id,
    created_at: r.created_at,
    algorithm_version: r.algorithm_version,
    source: m.source,
    frame_count: m.frameCount,
    valid_frames: m.validFrames,
    R1: m.R1, R2: m.R2, R3: m.R3, R4: m.R4, R5: m.R5,
    z1: m.z1, z2: m.z2, z3: m.z3, z4: m.z4, z5: m.z5,
    A_symmetry: m.A_symmetry,
    P1: m.proportions.P1, P2: m.proportions.P2, P3: m.proportions.P3,
    P4: m.proportions.P4, P5: m.proportions.P5, P6: m.proportions.P6,
    yaw: m.pose.yaw, pitch: m.pose.pitch, roll: m.pose.roll,
    distance_cm: m.perspective?.distanceCm ?? '',
    frame_std_R1: m.frameStd.R1,
    frame_std_balance: m.frameStd.balance,
    face_shape: r.face_shape,
    confidence: r.confidence ?? m.confidence,
    symmetry_score: r.symmetry_score,
    proportion_score: r.proportion_score,
    balance_score: r.face_score,
    level: r.level,
  } // prettier-ignore
}

/** Parser CSV sederhana (mendukung tanda kutip ganda). */
export function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((c) => c !== '')) rows.push(row)
  const [header, ...body] = rows
  if (!header) return []
  return body.map((cells) => Object.fromEntries(header.map((h, i) => [h.trim(), (cells[i] ?? '').trim()])))
}

/** Baris CSV → metrik inti untuk dihitung ulang dengan konfigurasi lain. */
export function csvRowToCore(r: Record<string, string>): CoreMetrics | null {
  const num = (k: string) => Number(r[k])
  const keys = ['R1', 'R2', 'R3', 'R4', 'R5', 'A_symmetry', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6']
  if (keys.some((k) => r[k] === undefined || r[k] === '' || !Number.isFinite(num(k)))) return null
  const proportions = Object.fromEntries(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map((k) => [k, num(k)])) as Record<ProportionKey, number>
  return {
    ratios: { R1: num('R1'), R2: num('R2'), R3: num('R3'), R4: num('R4'), R5: num('R5') },
    aSymmetry: num('A_symmetry'),
    proportions,
    source: r.source === 'camera' ? 'camera' : 'upload',
  }
}
