import type { Row } from './model'
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from 'recharts'

export function StudyChart({ data }: { data: { name: string; minutes: number }[] }) {
  return (
    <div className="chart">
      <ResponsiveContainer>
        <AreaChart data={data}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="name" axisLine={false} tickLine={false} minTickGap={20} />
          <YAxis
            width={32}
            axisLine={false}
            tickLine={false}
            domain={[0, 'auto']}
            allowDecimals={false}
          />
          <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)' }} />
          <Area
            type="monotone"
            dataKey="minutes"
            fill="var(--accent)"
            stroke="var(--accent)"
            fillOpacity={0.12}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ContestChart({ contests }: { contests: Row[] }) {
  return (
    <div className="chart">
      <ResponsiveContainer>
        <LineChart data={contests.map((c) => ({ ...c, solved: c.solved ? Number(c.solved) : null }))}>
          <CartesianGrid stroke="var(--line)" />
          <XAxis dataKey="date" />
          <YAxis allowDecimals={false} />
          <Tooltip contentStyle={{ background: 'var(--surface)' }} />
          <Line dataKey="solved" stroke="var(--accent)" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
