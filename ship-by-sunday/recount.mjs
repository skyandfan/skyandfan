// Recount a public Ship by Sunday snapshot. Node.js 20+, no packages or keys.
// Only the publisher's JSON file is requested. Individual source URLs are never fetched.
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const [input, omit, ...extra] = process.argv.slice(2)
if (!input || extra.length) {
  console.error('Usage: node recount.mjs <YYYY-MM-DD or local.json> [source-to-exclude]')
  process.exit(2)
}
const base = 'https://findyou.cv/research/'
async function readIssue(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return JSON.parse(await readFile(value, 'utf8'))
  const response = await fetch(base + value + '.json', { redirect: 'error', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Dataset unavailable (HTTP ' + response.status + ')')
  const report = await response.json()
  assert.equal(report.report, base + value, 'Date does not match the report')
  return report
}
const inputData = await readIssue(input)
const { schemaVersion, report, fromExclusive, toInclusive, formats, entries } = inputData
assert.equal(schemaVersion, 1)
assert.match(report, /^https:\/\/findyou\.cv\/research\/\d{4}-\d{2}-\d{2}$/)
const from = Date.parse(fromExclusive), to = Date.parse(toInclusive)
assert.equal(to - from, 7 * 86400000, 'Expected a seven-day collection window')
const keys = new Set(formats.map(format => format.id))
assert.equal(keys.size, formats.length)
const links = new Set()
for (const post of entries) {
  assert(typeof post.source === 'string' && post.source.trim())
  const url = new URL(post.url)
  assert(url.protocol === 'https:' && !url.username && !url.password)
  assert(!links.has(url.href), 'Repeated original URL')
  links.add(url.href)
  const when = Date.parse(post.posted)
  assert(when > from && when <= to, 'Original post outside the window')
  assert(Array.isArray(post.groups) && post.groups.every(id => keys.has(id)))
  assert.equal(new Set(post.groups).size, post.groups.length)
}
if (omit && !entries.some(p => p.source === omit)) throw new Error('Source not present in this sample')
const sample = entries.filter(p => p.source !== omit)
assert(sample.length, 'No posts left')
const sources = rows => {
  const result = new Map()
  for (const p of rows) result.set(p.source, (result.get(p.source) || 0) + 1)
  return [...result].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
}
const mix = new Map(sources(sample))
const pct = (n, total) => total ? (100 * n / total).toFixed(1) + '%' : 'n/a'
console.log(report)
console.log(fromExclusive, 'to', toInclusive, '(UTC)')
console.log(sample.length, 'posts from', mix.size, 'sources', omit ? 'excluding ' + omit : '')
const rows = formats.map(({id, label}) => {
  const matches = sample.filter(t => t.groups.includes(id))
  const counts = sources(matches)
  const [source = '', amount = 0] = counts[0] || []
  return [label, matches.length, counts.length, source, amount, pct(amount, matches.length), pct(mix.get(source), source ? sample.length : 0)]
}).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
console.log('Format\tPosts\tSources\tLeading source\tCount\tWithin group\tAcross sample')
for (const row of rows) console.log(row.join('\t'))
console.log('Groups overlap. A mention is not a purchase or a unique person.')
