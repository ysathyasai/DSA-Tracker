import { useEffect, useState } from 'react'
import type { Row } from './model'

// The service worker precaches these modules for offline visits. Routes without
// charts don't need to evaluate the chart library during startup.
function useCharts() {
  const [charts, set] = useState<typeof import('./chartComponents') | null>()
  useEffect(() => {
    void import('./chartComponents').then(set, () => set(null))
  }, [])
  return charts
}

function Placeholder({ failed }: { failed: boolean }) {
  return (
    <div className="chart" role="status">
      <p>{failed ? 'Chart unavailable. Reload when online to retry.' : 'Loading chart…'}</p>
    </div>
  )
}

export function StudyChart({ data }: { data: { name: string; minutes: number }[] }) {
  const charts = useCharts()
  if (!charts) return <Placeholder failed={charts === null} />
  const { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } = charts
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
  const charts = useCharts()
  if (!charts) return <Placeholder failed={charts === null} />
  const { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } = charts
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
