import { matches, normalize, type Row } from './model'

// Restrict duplicate checks to possible matches. Keep matches() authoritative for
// missing platforms and title fallback when just one row has an external ID.
export class ProblemIndex {
  private buckets = new Map<string, Row[]>()

  add(row: Row) {
    if (row.kind !== 'problem') return
    const title = normalize(row.title)
    for (const key of [
      'title:' + title,
      row.external ? 'id:' + normalize(row.external) : 'unnumbered:' + title,
    ]) {
      const bucket = this.buckets.get(key)
      if (bucket) bucket.push(row)
      else this.buckets.set(key, [row])
    }
  }

  hasOther(row: Row) {
    if (row.kind !== 'problem') return false
    const duplicate = (key: string) =>
      this.buckets.get(key)?.some((other) => other.id !== row.id && matches(row, other)) ?? false
    return row.external
      ? duplicate('id:' + normalize(row.external)) || duplicate('unnumbered:' + normalize(row.title))
      : duplicate('title:' + normalize(row.title))
  }
}
