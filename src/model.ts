import { v5 as uuid } from 'uuid'
export const kinds = [
  'problem',
  'attempt',
  'revision',
  'mistake',
  'contest',
  'drill',
  'session',
  'note',
  'topic',
  'settings',
] as const
export type Kind = (typeof kinds)[number]
export type Row = { kind: Kind; id: string; title: string; date: string } & Record<string, string>
export const outcomes = [
  'Not started',
  'Attempted',
  'Stuck',
  'Solved with help',
  'Accepted, assistance unknown',
  'Solved independently',
  'Optimized',
  'Needs revision',
  'Mastered',
]
export const platforms = [
  'LeetCode',
  'Codeforces',
  'CodeChef',
  'HackerRank',
  'GitHub',
  'Smart Interviews',
  'College assessment',
  'CSES',
  'Other',
]
export const levels = ['Easy', 'Medium', 'Hard']
export const grades = ['Again', 'Hard', 'Good', 'Easy']
export const reasons = [
  'Misunderstood question',
  'Incorrect algorithm selection',
  'Missed easy question',
  'Missed edge case',
  'Off-by-one error',
  'Integer overflow',
  'Incorrect STL usage',
  'Time limit exceeded',
  'Memory limit exceeded',
  'Poor complexity analysis',
  'Overcomplicated approach',
  'Careless implementation',
  'Poor contest time management',
]
export const feedback = [
  'Rewrite inputs, constraints and output in your own words before coding.',
  'Identify a brute force baseline. Which repeated operation can a data structure remove?',
  'Scan every question in five minutes. Rank by confidence and start with a quick win.',
  'Write tests for empty, singleton, duplicate and maximum-size inputs first.',
  'Write the interval invariant. Trace both boundaries on two elements.',
  'Estimate the largest intermediate value. Promote before multiplying with 1LL.',
  'Check iterator invalidation and operation costs. Reproduce the failing call in isolation.',
  'Compare loop count with input bounds. Replace repeated scans with prefix sums or hashing.',
  'Calculate bytes per state. Try a rolling array for dependent DP rows.',
  'Write costs next to each loop including STL calls. Check against maximum input.',
  'Solve a tiny example by hand. Look for a direct scan or greedy invariant before DP.',
  'Dry-run two samples. Inspect initial values, loop bounds and return value.',
  'Set a 15-minute checkpoint. Switch questions when you have no new direction.',
]
export const weights = {
  Independence: 24,
  Difficulty: 16,
  Recall: 12,
  Retention: 12,
  Patterns: 10,
  Complexity: 8,
  Optimization: 10,
  Consistency: 8,
}
export function day(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function shift(date: string, n: number) {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return day(d)
}
export const create = (kind: Kind, values: Record<string, string> = {}): Row => ({
  kind,
  id: crypto.randomUUID(),
  title: '',
  date: day(),
  ...values,
})
export const num = (v?: string) => (Number.isFinite(Number(v)) ? Number(v) : 0)
export const duration = (n: number) =>
  n >= 60 ? Math.floor(n / 60) + 'h ' + (n % 60 ? Math.round(n % 60) + 'm' : '') : Math.round(n) + 'm'
export const percent = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0)
export const normalize = (s: string) => s?.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, '') || ''
// Two clients that independently add the same platform problem create competing versions of one record.
export function problemId(r: Row) {
  const key = r.external ? 'id:' + normalize(r.external) : 'title:' + normalize(r.title)
  return uuid(normalize(r.platform) + ':' + key, '74ae95df-a4ba-4f18-b7dd-a8fa512fccb7')
}
export function matches(a: Row, b: Row) {
  if (a.kind !== b.kind) return false
  if (a.id === b.id) return true
  if (a.kind !== 'problem') return false
  if (a.platform && b.platform && normalize(a.platform) !== normalize(b.platform)) return false
  return a.external && b.external
    ? normalize(a.external) === normalize(b.external)
    : normalize(a.title) === normalize(b.title)
}
export const solved = (p: Row) =>
  !!p.assistance || outcomes.slice(3, 7).includes(p.status) || p.status === 'Mastered'
export function classify(p: Row) {
  if (p.status === 'Solved with help' || (solved(p) && (num(p.hints) > 0 || p.viewed === 'Yes')))
    return 'Assisted'
  if (p.status === 'Solved independently') return 'Independent'
  if (p.status === outcomes[4]) return 'Unknown'
  if (['Not started', 'Stuck', 'Attempted'].includes(p.status)) return ''
  return p.assistance || (solved(p) ? 'Unknown' : '')
}
export function prepare(p: Row): Row {
  const assistance = classify(p)
  const status =
    assistance === 'Assisted' && p.status === 'Solved independently' ? outcomes[3] : p.status
  return { ...p, status, assistance, next: p.next || (assistance ? shift(p.date, 1) : '') }
}
export function review(p: Row, grade: string, date = day()): Row {
  const stage =
    grade === 'Again'
      ? 0
      : Math.max(0, Math.min(6, num(p.stage) + ({ Hard: -1, Good: 1, Easy: 2 }[grade] ?? 0)))
  return {
    ...p,
    stage: String(stage),
    next: shift(date, [1, 3, 7, 14, 30, 60, 90][stage]),
    status:
      grade === 'Again'
        ? 'Needs revision'
        : stage >= 5 && p.assistance === 'Independent'
          ? 'Mastered'
          : p.status,
  }
}
export function stats(rows: Row[], today = day()) {
  const problems = rows.filter((r) => r.kind === 'problem')
  const revisions = rows.filter((r) => r.kind === 'revision')
  const wins = problems.filter(solved)
  const independent = wins.filter((p) => classify(p) === 'Independent').length
  const assisted = wins.filter((p) => classify(p) === 'Assisted').length
  const attempted = new Set(rows.filter((r) => r.kind === 'attempt').map((r) => r.problem))
  const activity = rows.filter(
    (r) =>
      ['contest', 'revision', 'session', 'drill', 'attempt', 'mistake', 'note'].includes(r.kind) ||
      (r.kind === 'problem' && r.status !== 'Not started' && !attempted.has(r.id)),
  )
  const days = new Map<string, Row[]>()
  const totals = new Map<string, number>()
  for (const a of activity) {
    const entries = days.get(a.date)
    if (entries) entries.push(a)
    else days.set(a.date, [a])
    totals.set(a.date, (totals.get(a.date) ?? 0) + num(a.minutes))
  }
  const minutes = (start = '', end = today) => {
    if (start === end) return totals.get(start) ?? 0
    let total = 0
    for (const [date, value] of totals) if (date >= start && date <= end) total += value
    return total
  }
  const dates = [...days.keys()].filter((d) => d <= today).sort()
  let streak = 0,
    longest = 0,
    last = ''
  for (const date of dates) {
    streak = last && shift(last, 1) === date ? streak + 1 : 1
    longest = Math.max(longest, streak)
    last = date
  }
  if (last < shift(today, -1)) streak = 0
  const due = problems
    .filter((p) => p.next && p.next <= today)
    .sort((a, b) => a.next.localeCompare(b.next))
  const drills = rows.filter((r) => r.kind === 'drill')
  return {
    problems,
    revisions,
    wins,
    independent,
    assisted,
    activity,
    days,
    minutes,
    streak,
    longest,
    last,
    due,
    drills,
    independence: percent(independent, wins.length),
    recall: percent(revisions.filter((r) => r.grade !== 'Again').length, revisions.length),
    patterns: percent(drills.filter((d) => d.guess === d.title).length, drills.length),
  }
}
export function mastery(rows: Row[], topic: string, settings: Row, today = day()) {
  const related = rows.filter((r) => r.topic === topic)
  const ps = related.filter((r) => r.kind === 'problem' && r.status !== 'Not started')
  const wins = ps.filter(solved)
  const own = wins.filter((p) => classify(p) === 'Independent')
  const reviews = related.filter((r) => r.kind === 'revision')
  const drills = related.filter((r) => r.kind === 'drill')
  const recalled = reviews.filter((r) => r.grade !== 'Again')
  const factors = {
    Independence: own.length / Math.max(4, ps.length),
    Difficulty:
      Math.min(
        1,
        own.reduce((s, p) => s + ({ Easy: 0.15, Medium: 1, Hard: 2 }[p.difficulty] || 0), 0) / 6,
      ) * (own.some((p) => p.difficulty === 'Hard') ? 1 : 0.6),
    Recall: recalled.length / Math.max(3, reviews.length),
    Retention:
      wins.filter((p) => num(p.stage) >= 3 && p.next >= today).length / Math.max(wins.length, 3),
    Patterns: drills.filter((r) => r.guess === r.title).length / Math.max(3, drills.length),
    Complexity: wins.filter((p) => p.time && p.space).length / Math.max(3, wins.length),
    Optimization:
      own.filter((p) => p.approach && ['Optimized', 'Mastered'].includes(p.status)).length /
      Math.max(wins.length, 3),
    Consistency: Math.min(
      1,
      new Set(
        related
          .filter((r) => ['attempt', 'revision', 'drill', 'session'].includes(r.kind))
          .map((r) => r.date),
      ).size / 7,
    ),
  }
  let sum = 0,
    total = 0
  const detail = Object.entries(factors).map(([key, val]) => {
    const weight = num(settings[key] ?? String(weights[key as keyof typeof weights]))
    sum += val * weight
    total += weight
    return { key, weight, value: Math.round(val * 100) }
  })
  const score = Math.min(
    percent(sum, total),
    own.some((p) => p.difficulty === 'Hard') && recalled.length >= 3 ? 100 : 79,
  )
  return {
    score,
    detail,
    level:
      score >= 80
        ? 'Mastery'
        : score >= 55
          ? 'Proficiency'
          : score >= 25
            ? 'Understanding'
            : score
              ? 'Familiarity'
              : 'Unassessed',
    active: !!(ps.length || drills.length || reviews.length),
  }
}
