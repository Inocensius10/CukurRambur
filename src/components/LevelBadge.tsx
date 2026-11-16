import { LEVEL_COLOR } from '../lib/constants'
import type { Level } from '../lib/types'

export default function LevelBadge({ level, size = 'lg' }: { level: Level; size?: 'sm' | 'lg' }) {
  const cls = LEVEL_COLOR[level] ?? LEVEL_COLOR.C
  const long = level === 'Sempurna'
  if (size === 'sm') {
    return <span className={`badge bg-gradient-to-br font-bold ${cls}`}>{long ? 'Sempurna' : `Level ${level}`}</span>
  }
  return (
    <div className={`grid h-24 w-24 place-items-center rounded-3xl bg-gradient-to-br shadow-xl ${cls}`} title={`Level ${level}`}>
      <div className="text-center leading-none">
        <div className={`font-display ${long ? 'text-3xl' : 'text-6xl'}`}>{level}</div>
        <div className="text-[10px] font-bold uppercase tracking-widest">Level</div>
      </div>
    </div>
  )
}
