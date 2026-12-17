import { useState } from 'react'
import { duration, type Row } from './model'

export function StudyChart({ data }: { data: { name: string; minutes: number }[] }) {
  return (
    <TouchChart
      title="Study time by day"
      labels={data.map((d) => d.name)}
      values={data.map((d) => d.minutes)}
      format={duration}
    />
  )
}

export function ContestChart({ contests }: { contests: Row[] }) {
  const series = contests.filter((c) => c.solved)
  return (
    <TouchChart
      title="Problems solved by contest"
      labels={series.map((c) => c.date)}
      values={series.map((c) => Number(c.solved))}
      descriptions={series.map((c) => c.title)}
      format={(n) => n + ' solved'}
    />
  )
}

/** A single slider lets touch and screen-reader users inspect even a long series. */
function TouchChart({
  title,
  labels,
  values,
  descriptions,
  format,
}: {
  title: string
  labels: string[]
  values: number[]
  descriptions?: string[]
  format: (value: number) => string
}) {
  const last = labels.length - 1
  const [selected, select] = useState<number>()
  const current = Math.min(last, selected ?? last)
  const peak = values.reduce((max, n) => Math.max(max, n), 0)
  const label = labels[current] + ' · ' + format(values[current])
  // A single SVG keeps drawing costs low for large contest imports.
  const step = 1000 / values.length
  const marks =
    labels.length === 7 && !descriptions
      ? [0, 1, 2, 3, 4, 5, 6]
      : last > 1 && !descriptions
        ? [0, Math.floor(last / 2), last]
        : last
          ? [0, last]
          : [0]
  return (
    <div className="studyChart">
      <div className="chartLabel">
        <b>{label}</b>
        <small>Peak · {format(peak)}</small>
      </div>
      {descriptions && <small className="contestName">{descriptions[current]}</small>}
      <div className="studyBars">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          {values.map((value, i) => {
            const height = peak ? (100 * value) / peak : 0
            return (
              <rect
                key={i}
                x={step * (i + 0.1)}
                width={step * 0.8}
                y={100 - height}
                height={height}
                fill="var(--accent)"
                opacity={i === current ? 1 : 0.55}
                rx={Math.min(8, step * 0.25)}
                ry={Math.min(height / 2, 3)}
              />
            )
          })}
          <rect
            x={step * (current + 0.1)}
            width={step * 0.8}
            height="100"
            rx={Math.min(8, step * 0.25)}
            ry="3"
            stroke="var(--accent)"
            vectorEffect="non-scaling-stroke"
            fill="var(--accent)"
            fillOpacity=".08"
          />
        </svg>
        {last > 0 && (
          <input
            type="range"
            min={0}
            max={last}
            value={current}
            onChange={(e) => select(+e.target.value)}
            aria-label={title}
            aria-valuetext={descriptions ? descriptions[current] + ', ' + label : label}
          />
        )}
      </div>
      <div className="chartLabel">
        {marks.map((i) => (
          <span key={i}>{labels[i]}</span>
        ))}
      </div>
    </div>
  )
}
