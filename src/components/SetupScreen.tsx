import { Database } from 'lucide-react'
import { supabaseConfigProblem } from '../lib/supabase'
import { Logo } from './ui'

/** Ditampilkan bila .env belum diisi agar aplikasi tidak crash. */
export default function SetupScreen() {
  return (
    <div className="bg-barber flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-lg space-y-4">
        <Logo />
        <div className="flex items-center gap-2 text-gold-400">
          <Database className="h-5 w-5" />
          <h1 className="text-3xl">Supabase belum dikonfigurasi</h1>
        </div>
        {supabaseConfigProblem && (
          <p className="rounded-xl border border-gold-400/30 bg-gold-400/10 p-3 text-sm text-gold-300">{supabaseConfigProblem}</p>
        )}
        <p className="text-sm font-semibold text-white">Di komputer (lokal):</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-300">
          <li>
            Salin file <code className="text-gold-300">.env.example</code> menjadi <code className="text-gold-300">.env</code>.
          </li>
          <li>
            Buka Dashboard Supabase → project <b>CukurRambut</b> → <b>Project Settings → API</b>.
          </li>
          <li>
            Isi <code className="text-gold-300">VITE_SUPABASE_URL</code> dengan Project URL dan{' '}
            <code className="text-gold-300">VITE_SUPABASE_ANON_KEY</code> dengan <i>anon public key</i>.
          </li>
          <li>
            Jalankan <code className="text-gold-300">supabase/migrations/001_init.sql</code> di SQL Editor.
          </li>
          <li>
            Hentikan lalu jalankan ulang <code className="text-gold-300">npm run dev</code>.
          </li>
        </ol>
        <p className="text-sm font-semibold text-white">Di Vercel:</p>
        <p className="text-sm text-ink-300">
          Project → <b>Settings → Environment Variables</b> → tambahkan <code className="text-gold-300">VITE_SUPABASE_URL</code> dan{' '}
          <code className="text-gold-300">VITE_SUPABASE_ANON_KEY</code> (tanpa tanda kutip), lalu buka <b>Deployments</b> → <b>Redeploy</b>. Env variable baru
          berlaku setelah build ulang.
        </p>
        <p className="text-xs text-ink-400">Detail lengkap ada di README.md.</p>
      </div>
    </div>
  )
}
