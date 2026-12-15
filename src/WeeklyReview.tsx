import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Download, Target } from 'lucide-react'
import { day, shift } from './model'
import { download } from './transfer'
import { Modal, go, useForge } from './ui'
import { weeklyReport } from './weekly'
import './weekly.css'

const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const range = (week: { start: string; end: string }) =>
  format.formatRange(new Date(week.start + 'T12:00'), new Date(week.end + 'T12:00'))

export function WeeklyReview() {
  const { close, data } = useForge()
  const [offset, move] = useState(0)
  const report = weeklyReport(data.activity, shift(day(), -7 * offset))
  const { now, tip } = report
  const earliest = data.activity.reduce((date, r) => (r.date < date ? r.date : date), day())
  return (
    <Modal title="Weekly review" close={close} wide>
      <div className="weekSteps">
        <button
          className="icon"
          aria-label="Previous seven days"
          disabled={earliest >= now.start}
          onClick={() => move(offset + 1)}
        >
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          <b>{range(now)}</b>
          <small>vs {range(report.before)}</small>
        </div>
        <button
          className="icon"
          aria-label="Next seven days"
          disabled={!offset}
          onClick={() => move(offset - 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <section className="weekTip">
        <h2>
          <Target />
          {tip.evidence}
        </h2>
        <p>{tip.advice}</p>
        <button
          className="textLink"
          onClick={() => {
            close()
            go(tip.page)
          }}
        >
          {tip.action}
          <ArrowRight />
        </button>
      </section>
      <table className="weekTable">
        <caption>{report.change}</caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Selected</th>
            <th scope="col">Previous</th>
          </tr>
        </thead>
        <tbody>
          {report.table.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.current}</td>
              <td>{r.previous}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>{report.note}</small>
      {report.findings.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="actions end">
        <button className="secondary" onClick={() => download(report.text, 'txt')}>
          <Download />
          Save report
        </button>
      </div>
    </Modal>
  )
}
