import {
  classify,
  duration,
  feedback,
  grades,
  num,
  percent,
  reasons,
  shift,
  solved,
  type Row,
} from './model'

function mostCommon(values: string[]) {
  const counts = new Map<string, number>()
  for (const value of values) if (value) counts.set(value, (counts.get(value) || 0) + 1)
  return [...counts.entries()].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]
}

// Consume stats.activity so a tracked problem and its first attempt are never counted twice.
function week(activity: Row[], end: string) {
  const start = shift(end, -6)
  const rows = activity.filter((r) => r.date >= start && r.date <= end)
  const attempts = rows.filter((r) => r.kind === 'attempt' || r.kind === 'problem')
  const accepted = attempts.filter(solved)
  const independent = accepted.filter((r) => classify(r) === 'Independent')
  const assisted = accepted.filter((r) => classify(r) === 'Assisted')
  const revisions = rows.filter((r) => r.kind === 'revision' && grades.includes(r.grade))
  const again = revisions.filter((r) => r.grade === 'Again')
  const drills = rows.filter((r) => r.kind === 'drill' && r.guess)
  const contests = rows.filter((r) => r.kind === 'contest' && r.missed !== undefined && r.missed !== '')
  const mistakes = rows.filter((r) => r.kind === 'mistake' && r.category)
  const struggle = mostCommon(
    [...attempts.filter((r) => !solved(r)), ...assisted, ...again].map((r) => r.topic),
  )
  return {
    start,
    end,
    active: new Set(rows.map((r) => r.date)).size,
    minutes: rows.reduce((n, r) => n + num(r.minutes), 0),
    attempts: attempts.length,
    independent: independent.length,
    assisted: assisted.length,
    unknown: accepted.length - assisted.length - independent.length,
    total: revisions.length,
    recalled: revisions.length - again.length,
    correct: drills.filter((r) => r.guess === r.title).length,
    patterns: drills.length,
    missed: contests.length ? contests.reduce((n, r) => n + num(r.missed), 0) : null,
    mistake: mostCommon(mistakes.map((r) => r.category)),
    struggle,
  }
}
type Week = ReturnType<typeof week>
type Tip = { evidence: string; advice: string; page: string; action: string }
function nextStep(w: Week): Tip {
  if (!w.active)
    return {
      evidence: 'No entries for these seven days',
      advice: 'Choose a short task in the daily planner and record the time you actually spend.',
      page: 'planner',
      action: 'Open planner',
    }
  if (w.missed)
    return {
      evidence: w.missed + ' easy ' + (w.missed === 1 ? 'problem' : 'problems') + ' missed in contests',
      advice: 'Scan every question before coding. Start with the easiest one you can explain aloud.',
      page: 'mocks',
      action: 'Try a mock contest',
    }
  if (w.total > w.recalled)
    return {
      evidence: 'Rated Again · ' + (w.total - w.recalled) + ' of ' + w.total,
      advice:
        'Choose Difficult recall in guided review. Write the invariant from memory before comparing your code.',
      page: 'revisions',
      action: 'Open revisions',
    }
  if (w.mistake) {
    const [name, count] = w.mistake
    return {
      evidence: name + ' × ' + count,
      advice:
        feedback[reasons.indexOf(name)] ||
        'Review the cause and choose one check to run on your next attempt.',
      page: 'journal',
      action: 'Open mistake journal',
    }
  }
  if (w.struggle)
    return {
      evidence: w.struggle[0] + ' · ' + w.struggle[1] + ' assisted or unsolved',
      advice:
        'Retry one problem in this topic before looking at hints. Explain what makes the approach work.',
      page: 'problems',
      action: 'Open problems',
    }
  if (w.patterns > w.correct)
    return {
      evidence: 'Incorrect pattern guesses · ' + (w.patterns - w.correct),
      advice: 'Name the constraint that rules out brute force before choosing the next algorithm.',
      page: 'lab',
      action: 'Practise patterns',
    }
  return {
    evidence: w.independent ? 'Independent solves · ' + w.independent : 'Active days · ' + w.active,
    advice:
      'Try a timed interview. Predict the outputs first and check your explanation against the reference.',
    page: 'mocks',
    action: 'Try a mock interview',
  }
}
function ratio(n: number, d: number) {
  return d ? n + '/' + d + ' · ' + percent(n, d) + '%' : '—'
}
export function weeklyReport(activity: Row[], end: string) {
  const now = week(activity, end)
  const before = week(activity, shift(end, -7))
  const tip = nextStep(now)
  const metrics: [string, (w: Week) => string][] = [
    ['Study time', (w) => duration(w.minutes)],
    ['Active days', (w) => w.active + '/7'],
    ['Problem attempts', (w) => String(w.attempts)],
    ['Independent solves', (w) => String(w.independent)],
    ['Assisted solves', (w) => String(w.assisted)],
    ['Accepted, help unknown', (w) => String(w.unknown)],
    ['Successful recall', (w) => ratio(w.recalled, w.total)],
    ['Correct patterns', (w) => ratio(w.correct, w.patterns)],
    ['Missed easy problems', (w) => (w.missed === null ? '—' : String(w.missed))],
  ]
  const table = metrics.map(([label, format]) => ({
    label,
    current: format(now),
    previous: format(before),
  }))
  const difference = now.minutes - before.minutes
  const change = !difference
    ? 'Same study time as the previous week'
    : duration(Math.abs(difference)) + (difference > 0 ? ' more' : ' less') + ' than the previous week'
  const range = now.start + ' to ' + now.end
  const comparison = before.start + ' to ' + before.end
  const findings = [
    ...(now.struggle
      ? [
          now.struggle[0] +
            ' · ' +
            now.struggle[1] +
            ' assisted attempts, unsolved attempts or failed reviews combined',
        ]
      : []),
    ...(now.mistake ? ['Most frequent journal entry · ' + now.mistake[0] + ' × ' + now.mistake[1]] : []),
  ]
  const note =
    'Solves count accepted attempts, including retries. Recall includes Hard, Good and Easy ratings. A dash means no results were recorded.'
  const text = [
    'DSA Forge · Weekly review',
    range,
    'Previous week · ' + comparison,
    '',
    change,
    '',
    'Metric | Selected | Previous',
    ...table.map((r) => [r.label, r.current, r.previous].join(' | ')),
    '',
    note,
    '',
    ...findings,
    '',
    'Next practice',
    tip.evidence,
    tip.advice,
    '',
  ].join('\n')
  return { now, before, tip, table, range, comparison, change, note, findings, text }
}
