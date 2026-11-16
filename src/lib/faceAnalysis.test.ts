import { describe, expect, it } from 'vitest'
import canonical from './__fixtures__/canonicalFace.json'
import {
  FaceAnalysisError,
  SHAPE_PROFILES,
  analyzeFaces,
  computeFaceScore,
  normalizeToPercent,
  rankShapes,
  ratiosToShapeScores,
  scoreToLevel,
  type Point,
} from './faceAnalysis'
import type { FaceShape } from './types'

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
const canonicalFace: Point[] = (canonical as number[][]).map(([x, y, z]) => ({ x, y, z }))

describe('normalizeToPercent', () => {
  it('selalu berjumlah 100', () => {
    expect(sum(normalizeToPercent({ a: 1, b: 1, c: 1 }))).toBe(100)
    expect(sum(normalizeToPercent({ a: 0.123, b: 0.456, c: 0.789, d: 0.001 }))).toBe(100)
    expect(sum(normalizeToPercent({ a: 0, b: 0, c: 0 }))).toBe(100)
  })
  it('mempertahankan urutan nilai', () => {
    const p = normalizeToPercent({ a: 5, b: 3, c: 2 })
    expect(p).toEqual({ a: 50, b: 30, c: 20 })
  })
})

describe('ratiosToShapeScores', () => {
  const shapes = Object.keys(SHAPE_PROFILES) as FaceShape[]

  it.each(shapes)('rasio ideal %s menghasilkan bentuk tersebut sebagai tertinggi', (shape) => {
    const scores = ratiosToShapeScores(SHAPE_PROFILES[shape])
    expect(sum(scores)).toBe(100)
    expect(rankShapes(scores)[0]).toBe(shape)
    Object.values(scores).forEach((v) => {
      expect(Number.isInteger(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(0)
    })
  })

  it('wajah sangat panjang condong ke lonjong, wajah pendek & lebar ke bulat/kotak', () => {
    expect(rankShapes(ratiosToShapeScores({ R1: 1.8, R2: 0.84, R3: 0.82, R4: 0.22 }))[0]).toBe('oblong')
    expect(['round', 'square']).toContain(rankShapes(ratiosToShapeScores({ R1: 1.1, R2: 0.84, R3: 0.88, R4: 0.25 }))[0])
  })

  it('k lebih besar membuat distribusi lebih tajam', () => {
    const r = { R1: 1.42, R2: 0.8, R3: 0.77, R4: 0.21 }
    const soft = ratiosToShapeScores(r, 4)
    const sharp = ratiosToShapeScores(r, 30)
    const top = rankShapes(sharp)[0]
    expect(sharp[top]).toBeGreaterThan(soft[top])
  })
})

describe('skor & level', () => {
  it('skor wajah dibatasi 60–98', () => {
    expect(computeFaceScore(0, 0)).toBe(60)
    expect(computeFaceScore(100, 100)).toBe(98)
    expect(computeFaceScore(80, 70)).toBe(75)
  })
  it('batas level S/A/B/C', () => {
    expect(scoreToLevel(98)).toBe('S')
    expect(scoreToLevel(90)).toBe('S')
    expect(scoreToLevel(89)).toBe('A')
    expect(scoreToLevel(80)).toBe('A')
    expect(scoreToLevel(79)).toBe('B')
    expect(scoreToLevel(70)).toBe('B')
    expect(scoreToLevel(69)).toBe('C')
  })
})

describe('analyzeFaces (model wajah kanonik MediaPipe)', () => {
  it('menghasilkan hasil valid untuk wajah rata-rata', () => {
    const r = analyzeFaces([canonicalFace], 1000, 1000)
    expect(sum(r.shapeScores)).toBe(100)
    expect(r.faceShape).toBe(rankShapes(r.shapeScores)[0])
    expect(r.symmetryScore).toBeGreaterThanOrEqual(95) // model kanonik simetris sempurna
    expect(r.faceScore).toBeGreaterThanOrEqual(60)
    expect(r.faceScore).toBeLessThanOrEqual(98)
    // Rasio wajah rata-rata setelah kalibrasi berada di sekitar oval
    expect(r.measurements.ratios.R1).toBeGreaterThan(1.3)
    expect(r.measurements.ratios.R1).toBeLessThan(1.5)
    expect(['oval', 'diamond', 'heart']).toContain(r.faceShape)
  })

  it('menolak foto tanpa wajah dan lebih dari satu wajah', () => {
    expect(() => analyzeFaces([], 1000, 1000)).toThrow(FaceAnalysisError)
    expect(() => analyzeFaces([canonicalFace, canonicalFace], 1000, 1000)).toThrow(/lebih dari satu/)
  })

  it('menolak wajah yang terlalu menoleh', () => {
    const turned = canonicalFace.map((p, i) => (i === 1 ? { ...p, x: p.x + 0.08 } : p))
    expect(() => analyzeFaces([turned], 1000, 1000)).toThrow(/menoleh/)
  })

  it('menolak kepala yang terlalu miring', () => {
    const a = (30 * Math.PI) / 180
    const tilted = canonicalFace.map((p) => {
      const dx = p.x - 0.5
      const dy = p.y - 0.5
      return { x: 0.5 + dx * Math.cos(a) - dy * Math.sin(a), y: 0.5 + dx * Math.sin(a) + dy * Math.cos(a) }
    })
    expect(() => analyzeFaces([tilted], 1000, 1000)).toThrow(/miring/)
  })

  it('menolak wajah yang terlalu kecil', () => {
    const small = canonicalFace.map((p) => ({ x: 0.5 + (p.x - 0.5) * 0.3, y: 0.5 + (p.y - 0.5) * 0.3 }))
    expect(() => analyzeFaces([small], 1000, 1000)).toThrow(/terlalu kecil/)
  })
})
