/** Memuat .env lalu .env.local (yang belakangan menimpa). Tidak butuh paket dotenv. */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function loadEnv() {
  for (const file of ['.env', '.env.local']) {
    const p = resolve(process.cwd(), file)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (!m) continue
      let val = m[2]
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1)
      process.env[m[1]] = val
    }
  }
}

export function requireEnv(...names: string[]): string {
  for (const n of names) if (process.env[n]) return process.env[n]!
  console.error(`\n❌ Variabel ${names.join(' / ')} belum diisi. Lihat .env.local.example dan README.\n`)
  process.exit(1)
}
