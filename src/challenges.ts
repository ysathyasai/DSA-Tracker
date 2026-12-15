export type Example = { values: number[]; k?: number }
export type Frame = { indices: number[]; state: string }
export type Challenge = {
  key: string
  title: string
  topic: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  prompt: string
  hint: string
  complexity: string
  code: string
  examples: Example[]
  sorted?: boolean
  positiveOrZero?: boolean
  window?: boolean
  run: (a: number[], k: number, log: (indices: number[], state: string) => void) => number
}

// Keys and examples are part of saved reports. Give revised problems new keys.
export const challenges: Challenge[] = [
  {
    key: 'climb',
    title: 'Peak gain',
    topic: 'Arrays',
    difficulty: 'Easy',
    prompt:
      'A trail records your altitude at each stop. Choose an earlier stop and a later one. Return the largest net rise between them, or 0 if you cannot gain altitude.',
    hint: 'Keep the lowest altitude seen before this stop. How much could you gain by ending here?',
    complexity: 'O(n) time · O(1) space',
    examples: [{ values: [8, 3, 6, 2, 9, 4] }, { values: [7, 4, 1] }, { values: [-5, -5, 0, -2] }],
    run(a, _, log) {
      let low = 0,
        best = 0
      a.forEach((x, i) => {
        if (x < a[low]) low = i
        best = Math.max(best, x - a[low])
        log(
          [low, i],
          'Lowest so far = ' + a[low] + ' · Net rise = ' + (x - a[low]) + ' · Best = ' + best,
        )
      })
      return best
    },
    code: 'int gain(const vector<int>& a) {\n    int low = a.front(), best = 0;\n    for (int x : a) {\n        low = min(low, x);\n        best = max(best, x - low);\n    }\n    return best;\n}',
  },
  {
    key: 'repeat',
    title: 'Duplicate check-in',
    topic: 'Hashing',
    difficulty: 'Easy',
    prompt:
      'Badge numbers arrive in order. Return the zero-based index of the first check-in whose badge has already appeared. Return −1 if all badges are distinct.',
    hint: 'Ask whether the badge is already in a set before adding it.',
    complexity: 'Expected O(n) time · O(n) space',
    examples: [{ values: [5, 2, 3, 2, 5] }, { values: [0, 0] }, { values: [-1, 4, 1] }],
    run(a, _, log) {
      const seen = new Set<number>()
      for (const [i, x] of a.entries()) {
        if (seen.has(x)) {
          log([i], x + ' was already present. Stop at index ' + i + '.')
          return i
        }
        seen.add(x)
        log([i], 'Add ' + x + ' · Distinct badges = ' + seen.size)
      }
      return -1
    },
    code: 'int repeated(const vector<int>& a) {\n    unordered_set<int> seen;\n    for (int i = 0; i < int(a.size()); ++i)\n        if (!seen.insert(a[i]).second) return i;\n    return -1;\n}',
  },
  {
    key: 'cutoff',
    title: 'Qualifying score',
    topic: 'Binary search',
    difficulty: 'Easy',
    sorted: true,
    prompt:
      'Scores are sorted in nondecreasing order. Return the first zero-based index with score at least k. Return the number of scores if nobody qualifies. Use logarithmic time.',
    hint: 'Keep a half-open interval [left, right). If the middle score qualifies, it can still be the first qualifying score.',
    complexity: 'O(log n) time · O(1) space',
    examples: [
      { values: [1, 3, 4, 4, 9], k: 4 },
      { values: [1, 3, 5], k: 6 },
      { values: [7], k: 0 },
    ],
    run(a, k, log) {
      let l = 0,
        r = a.length
      while (l < r) {
        const m = Math.floor((l + r) / 2)
        if (a[m] >= k) r = m
        else l = m + 1
        log(
          [m],
          'Probe ' +
            m +
            ' · ' +
            a[m] +
            (a[m] >= k ? ' ≥ ' : ' < ') +
            k +
            ' → left = ' +
            l +
            ', right = ' +
            r,
        )
      }
      return l
    },
    code: 'int cutoff(const vector<int>& a, int k) {\n    int l = 0, r = int(a.size());\n    while (l < r) {\n        int m = l + (r - l) / 2;\n        if (a[m] >= k) r = m;\n        else l = m + 1;\n    }\n    return l;\n}',
  },
  {
    key: 'energy',
    title: 'Battery streak',
    topic: 'Kadane’s algorithm',
    difficulty: 'Medium',
    prompt:
      'Each number is the change in charge during one minute. Choose a nonempty consecutive run of minutes and return its largest possible total change, even when every change is negative.',
    hint: 'At each minute decide whether extending the previous run beats starting over. Initialize your best with a real change.',
    complexity: 'O(n) time · O(1) space',
    examples: [{ values: [-2, 3, -1, 4, -5, 2] }, { values: [-3, -2, -5] }, { values: [0] }],
    run(a, _, log) {
      let sum = 0,
        best = a[0]
      a.forEach((x, i) => {
        const reset = i === 0 || sum < 0
        sum = reset ? x : sum + x
        best = Math.max(best, sum)
        log([i], (reset ? 'Start here' : 'Extend') + ' · Ending here = ' + sum + ' · Best = ' + best)
      })
      return best
    },
    code: 'long long streak(const vector<int>& a) {\n    long long sum = 0, best = a.front();\n    for (int x : a) {\n        sum = max(0LL, sum) + x;\n        best = max(best, sum);\n    }\n    return best;\n}',
  },
  {
    key: 'laps',
    title: 'Best lap block',
    topic: 'Sliding window',
    difficulty: 'Medium',
    window: true,
    prompt:
      'Lap scores may be negative. Return the maximum total over exactly k consecutive laps. You must select all k laps in the block.',
    hint: 'For each shift, add one incoming lap and remove one outgoing lap. Compare only full blocks.',
    complexity: 'O(n) time · O(1) space',
    examples: [
      { values: [4, -3, 7, 1, -8], k: 2 },
      { values: [-9, -4, -6], k: 1 },
      { values: [3, -1, 9], k: 3 },
    ],
    run(a, k, log) {
      let sum = 0,
        best = -Infinity
      a.forEach((x, i) => {
        sum += x
        if (i >= k) sum -= a[i - k]
        if (i >= k - 1) best = Math.max(sum, best)
        log(
          [Math.max(0, i - k + 1), i],
          'Running sum = ' + sum + (i < k - 1 ? ' · Waiting for ' + k + ' laps' : ' · Best = ' + best),
        )
      })
      return best
    },
    code: 'long long laps(const vector<int>& a, int k) {\n    long long sum = 0, best = LLONG_MIN;\n    for (int i = 0; i < int(a.size()); ++i) {\n        sum += a[i];\n        if (i >= k) sum -= a[i-k];\n        if (i >= k-1) best = max(sum, best);\n    }\n    return best;\n}',
  },
  {
    key: 'balance',
    title: 'Exact change',
    topic: 'Prefix sums',
    difficulty: 'Medium',
    prompt:
      'A ledger contains deposits and withdrawals in order. Count nonempty contiguous sections with total change exactly k. Count overlapping sections separately.',
    hint: 'Subtract k from the running sum. Count earlier prefixes with this value before inserting the current sum. Include the empty prefix.',
    complexity: 'Expected O(n) time · O(n) space',
    examples: [
      { values: [1, 2, 1, 2, -1], k: 3 },
      { values: [0, 0, 0], k: 0 },
      { values: [-2, 2, -2], k: -2 },
    ],
    run(a, k, log) {
      const counts = new Map([[0, 1]])
      let total = 0,
        sum = 0
      a.forEach((x, i) => {
        sum += x
        const hits = counts.get(sum - k) || 0
        total += hits
        log(
          [i],
          'Sum = ' +
            sum +
            ' · Earlier prefixes equal to ' +
            (sum - k) +
            ' = ' +
            hits +
            ' · Total = ' +
            total,
        )
        counts.set(sum, 1 + (counts.get(sum) || 0))
      })
      return total
    },
    code: 'long long sections(const vector<int>& a, int k) {\n    unordered_map<long long, int> freq{{0, 1}};\n    long long sum = 0, count = 0;\n    for (int x : a) {\n        sum += x;\n        count += freq[sum - k];\n        ++freq[sum];\n    }\n    return count;\n}',
  },
  {
    key: 'signal',
    title: 'Antenna link',
    topic: 'Two pointers',
    difficulty: 'Medium',
    positiveOrZero: true,
    prompt:
      'Antennas stand one unit apart. For two distinct antennas, link strength is the distance between them multiplied by the shorter height. Return the maximum strength, or 0 for a single antenna.',
    hint: 'Start at the ends. A narrower pair using the shorter antenna cannot improve the result.',
    complexity: 'O(n) time · O(1) space',
    examples: [{ values: [3, 8, 2, 1, 7, 4] }, { values: [5, 5] }, { values: [0, 0, 0] }],
    run(a, _, log) {
      let l = 0,
        r = a.length - 1,
        best = 0
      if (!r) log([0], 'One antenna cannot form a link.')
      while (l < r) {
        const h = Math.min(a[l], a[r])
        best = Math.max(best, h * (r - l))
        log(
          [l, r],
          'Strength = ' +
            h +
            ' × ' +
            (r - l) +
            ' · Best = ' +
            best +
            ' · Move ' +
            (a[l] <= a[r] ? 'left' : 'right') +
            ' inward',
        )
        if (a[l] <= a[r]) l++
        else r--
      }
      return best
    },
    code: 'long long strength(const vector<int>& a) {\n    long long best = 0;\n    int l = 0, r = int(a.size()) - 1;\n    while (l < r) {\n        best = max(best, 1LL * min(a[l], a[r]) * (r-l));\n        if (a[l] <= a[r]) ++l;\n        else --r;\n    }\n    return best;\n}',
  },
  {
    key: 'mural',
    title: 'Unbroken mural',
    topic: 'Stacks',
    difficulty: 'Hard',
    positiveOrZero: true,
    prompt:
      'Adjacent fence panels have unit width and share a baseline. A rectangular mural must fit below every panel top it spans. Return the maximum area using consecutive whole panels.',
    hint: 'Keep indices of increasing heights. When a lower panel arrives, pop taller heights and measure each width from the new stack top. Flush with a final zero.',
    complexity: 'O(n) time · O(n) space',
    examples: [{ values: [2, 1, 5, 6, 2, 3] }, { values: [4, 4, 4] }, { values: [0, 3, 0, 3, 2] }],
    run(a, _, log) {
      const stack: number[] = []
      let best = 0
      for (let i = 0; i <= a.length; i++) {
        while (stack.length && a[stack.at(-1)!] >= (a[i] ?? 0)) {
          const j = stack.pop()!
          const w = i - (stack.at(-1) ?? -1) - 1
          best = Math.max(best, w * a[j])
          log([j], 'Pop ' + j + ' · Area = ' + a[j] + ' × ' + w + ' · Best = ' + best)
        }
        if (i < a.length) {
          stack.push(i)
          log([i], 'Push ' + i + ' · Stack of indices = [' + stack.join(', ') + ']')
        }
      }
      return best
    },
    code: 'long long mural(const vector<int>& a) {\n    long long best = 0;\n    int n = int(a.size());\n    vector<int> st;\n    for (int i = 0; i <= n; ++i) {\n        int h = i == n ? 0 : a[i];\n        while (!st.empty() && a[st.back()] >= h) {\n            int height = a[st.back()];\n            st.pop_back();\n            int left = st.empty() ? -1 : st.back();\n            best = max(best, 1LL * height * (i-left-1));\n        }\n        if (i < n) st.push_back(i);\n    }\n    return best;\n}',
  },
]

export const bounds = (c: Challenge) =>
  '1 ≤ n ≤ 100,000 · ' +
  (c.positiveOrZero ? '0' : '−10⁶') +
  ' ≤ a[i] ≤ 10⁶' +
  (c.window ? ' · 1 ≤ k ≤ n' : c.examples[0].k !== undefined ? ' · |k| ≤ 10⁶' : '')
export const formatInput = ({ values, k }: Example) =>
  '[' + values.join(', ') + ']' + (k === undefined ? '' : ' · k = ' + k)
export function trace(c: Challenge, { values, k }: Example) {
  const frames: Frame[] = []
  const answer = c.run(values, k ?? 0, (indices, state) => frames.push({ indices, state }))
  return { answer, frames }
}

export function customExample(c: Challenge, raw: string, param: string): Example | string {
  const tokens = raw.trim().split(/\s*,\s*|\s+/)
  const valid = (s: string) => /^[+-]?\d+$/.test(s) && Math.abs(+s) <= 1e6
  if (tokens.length > 24 || !tokens.every(valid))
    return 'Enter 1–24 integers between −1,000,000 and 1,000,000.'
  const values = tokens.map(Number)
  if (c.sorted && values.some((v, i) => i > 0 && v < values[i - 1]))
    return 'Keep the scores sorted from low to high.'
  if (c.positiveOrZero && values.some((v) => v < 0)) return 'Heights must be nonnegative.'
  if (c.examples[0].k === undefined) return { values }
  if (!valid(param.trim())) return 'Enter an integer k between −1,000,000 and 1,000,000.'
  if (c.window && (+param < 1 || +param > values.length))
    return 'Use a block length from 1 to ' + values.length + '.'
  return { values, k: +param }
}
