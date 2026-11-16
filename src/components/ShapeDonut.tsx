import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { FACE_SHAPE_COLOR, FACE_SHAPE_LABEL } from '../lib/constants'
import { rankShapes } from '../lib/faceAnalysis'
import type { ShapeScores } from '../lib/types'

export default function ShapeDonut({ scores, animate = true }: { scores: ShapeScores; animate?: boolean }) {
  const order = rankShapes(scores)
  const data = order.map((s) => ({ key: s, name: FACE_SHAPE_LABEL[s], value: scores[s] }))
  const top = order[0]
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
      <div className="relative mx-auto h-[200px] w-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data.filter((d) => d.value > 0)}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={2}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={animate}
            >
              {data
                .filter((d) => d.value > 0)
                .map((d) => (
                  <Cell key={d.key} fill={FACE_SHAPE_COLOR[d.key]} />
                ))}
            </Pie>
            <Tooltip
              formatter={(v: number) => `${v}%`}
              contentStyle={{ background: '#1a1a1a', border: '1px solid #3a3a3a', borderRadius: 12, color: '#fff' }}
              itemStyle={{ color: '#fff' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-4xl leading-none text-white">{scores[top]}%</span>
          <span className="text-xs text-ink-400">{FACE_SHAPE_LABEL[top]}</span>
        </div>
      </div>
      <ul className="space-y-2">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-3 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: FACE_SHAPE_COLOR[d.key] }} />
            <span className={`w-20 ${d.key === top ? 'font-semibold text-white' : 'text-ink-300'}`}>{d.name}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700">
              <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${d.value}%`, background: FACE_SHAPE_COLOR[d.key] }} />
            </div>
            <span className="w-10 text-right tabular-nums text-ink-300">{d.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
