/* eslint-disable react-refresh/only-export-components -- file ini sengaja mengekspor komponen bersama helper/hook-nya */
import {
  GENDER_LABEL,
  GENDERS,
  HAIR_LENGTH_LABEL,
  HAIR_LENGTHS,
  HAIR_THICKNESS_LABEL,
  HAIR_THICKNESSES,
  HAIR_TYPE_LABEL,
  HAIR_TYPES,
  OCCUPATIONS,
  STYLE_PREF_LABEL,
  STYLE_PREFS,
} from '../lib/constants'
import type { Gender, HairLength, HairThickness, HairType, Profile, ProfileUpdate } from '../lib/types'
import { ChoiceChips, Field } from './ui'

export interface ProfileFormValues {
  full_name: string
  age: string
  gender: Gender | null
  occupation: string
  occupationOther: string
  hair_type: HairType | null
  hair_thickness: HairThickness | null
  hair_length: HairLength | null
  style_preferences: string[]
  phone: string
  consent: boolean
}

export type FormErrors = Partial<Record<keyof ProfileFormValues, string>>

const OTHER = 'Lainnya'

export function profileToValues(p: Profile | null): ProfileFormValues {
  const occ = p?.occupation ?? ''
  const known = (OCCUPATIONS as readonly string[]).includes(occ)
  const isOther = !known && occ !== ''
  return {
    full_name: p?.full_name ?? '',
    age: p?.age ? String(p.age) : '',
    gender: p?.gender ?? null,
    occupation: known ? occ : isOther ? OTHER : '',
    occupationOther: isOther ? occ.replace(/^Lainnya:\s*/, '') : '',
    hair_type: p?.hair_type ?? null,
    hair_thickness: p?.hair_thickness ?? null,
    hair_length: p?.hair_length ?? null,
    style_preferences: p?.style_preferences ?? [],
    phone: p?.phone ?? '',
    consent: p?.consent ?? false,
  }
}

export function valuesToUpdate(v: ProfileFormValues): ProfileUpdate {
  const other = v.occupationOther.trim()
  return {
    full_name: v.full_name.trim(),
    age: Number(v.age),
    gender: v.gender,
    occupation: v.occupation === OTHER ? (other ? `${OTHER}: ${other}` : OTHER) : v.occupation,
    hair_type: v.hair_type,
    hair_thickness: v.hair_thickness,
    hair_length: v.hair_length,
    style_preferences: v.style_preferences,
    phone: v.phone.trim() || null,
    consent: v.consent,
  }
}

export function validateStep(step: 1 | 2 | 3, v: ProfileFormValues): FormErrors {
  const e: FormErrors = {}
  if (step === 1) {
    if (v.full_name.trim().length < 2) e.full_name = 'Nama lengkap wajib diisi.'
    const age = Number(v.age)
    if (!v.age || !Number.isInteger(age) || age < 10 || age > 80) e.age = 'Umur harus angka 10–80.'
    if (!v.gender) e.gender = 'Pilih jenis kelamin.'
    if (!v.occupation) e.occupation = 'Pilih pekerjaan.'
    else if (v.occupation === OTHER && !v.occupationOther.trim()) e.occupationOther = 'Tuliskan pekerjaan Anda.'
  }
  if (step === 2) {
    if (!v.hair_type) e.hair_type = 'Pilih jenis rambut.'
    if (!v.hair_thickness) e.hair_thickness = 'Pilih ketebalan rambut.'
    if (!v.hair_length) e.hair_length = 'Pilih panjang rambut.'
    if (v.style_preferences.length === 0) e.style_preferences = 'Pilih minimal satu gaya.'
  }
  if (step === 3) {
    if (v.phone.trim() && !/^(\+?62|0)8[0-9]{7,12}$/.test(v.phone.replace(/[\s-]/g, ''))) e.phone = 'Format nomor WhatsApp tidak valid (contoh: 081234567890).'
    if (!v.consent) e.consent = 'Persetujuan wajib dicentang untuk melanjutkan.'
  }
  return e
}

export function validateAll(v: ProfileFormValues): FormErrors {
  return { ...validateStep(1, v), ...validateStep(2, v), ...validateStep(3, v) }
}

interface StepProps {
  values: ProfileFormValues
  errors: FormErrors
  set: <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => void
}

export function PersonalStep({ values, errors, set }: StepProps) {
  return (
    <div className="space-y-5">
      <Field label="Nama lengkap" required error={errors.full_name}>
        <input className="input" value={values.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Nama Anda" autoComplete="name" maxLength={80} />
      </Field>
      <Field label="Umur" required error={errors.age}>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          min={10}
          max={80}
          value={values.age}
          onChange={(e) => set('age', e.target.value.replace(/\D/g, '').slice(0, 2))}
          placeholder="10–80"
        />
      </Field>
      <Field label="Jenis kelamin" required error={errors.gender}>
        <ChoiceChips options={GENDERS.map((g) => ({ value: g, label: GENDER_LABEL[g] }))} value={values.gender} onChange={(v) => set('gender', v as Gender)} />
      </Field>
      <Field label="Pekerjaan" required error={errors.occupation}>
        <select className="input" value={values.occupation} onChange={(e) => set('occupation', e.target.value)}>
          <option value="">Pilih pekerjaan…</option>
          {OCCUPATIONS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </Field>
      {values.occupation === OTHER && (
        <Field label="Pekerjaan lainnya" required error={errors.occupationOther}>
          <input className="input" value={values.occupationOther} onChange={(e) => set('occupationOther', e.target.value)} placeholder="Tuliskan pekerjaan Anda" maxLength={60} />
        </Field>
      )}
    </div>
  )
}

export function HairStep({ values, errors, set }: StepProps) {
  return (
    <div className="space-y-5">
      <Field label="Jenis rambut" required error={errors.hair_type}>
        <ChoiceChips columns={4} options={HAIR_TYPES.map((v) => ({ value: v, label: HAIR_TYPE_LABEL[v] }))} value={values.hair_type} onChange={(v) => set('hair_type', v as HairType)} />
      </Field>
      <Field label="Ketebalan rambut" required error={errors.hair_thickness}>
        <ChoiceChips columns={3} options={HAIR_THICKNESSES.map((v) => ({ value: v, label: HAIR_THICKNESS_LABEL[v] }))} value={values.hair_thickness} onChange={(v) => set('hair_thickness', v as HairThickness)} />
      </Field>
      <Field label="Panjang rambut saat ini" required error={errors.hair_length}>
        <ChoiceChips columns={3} options={HAIR_LENGTHS.map((v) => ({ value: v, label: HAIR_LENGTH_LABEL[v] }))} value={values.hair_length} onChange={(v) => set('hair_length', v as HairLength)} />
      </Field>
      <Field label="Gaya yang disukai" required hint="Boleh pilih lebih dari satu" error={errors.style_preferences}>
        <ChoiceChips
          multiple
          columns={4}
          options={STYLE_PREFS.map((v) => ({ value: v, label: STYLE_PREF_LABEL[v] }))}
          value={values.style_preferences}
          onChange={(v) => set('style_preferences', v as string[])}
        />
      </Field>
    </div>
  )
}

export function ContactStep({ values, errors, set }: StepProps) {
  return (
    <div className="space-y-5">
      <Field label="No. WhatsApp (opsional)" error={errors.phone}>
        <input className="input" type="tel" inputMode="tel" value={values.phone} onChange={(e) => set('phone', e.target.value)} placeholder="081234567890" autoComplete="tel" maxLength={20} />
      </Field>
      <div>
        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${values.consent ? 'border-gold-400/60 bg-gold-400/5' : 'border-ink-600 bg-ink-800'}`}>
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#e0a83e]" checked={values.consent} onChange={(e) => set('consent', e.target.checked)} />
          <span className="text-sm text-ink-300">
            Saya setuju foto dan data saya disimpan untuk keperluan analisis. <span className="text-gold-400">*</span>
          </span>
        </label>
        {errors.consent && <p className="mt-1 text-xs text-red-400">{errors.consent}</p>}
      </div>
    </div>
  )
}
