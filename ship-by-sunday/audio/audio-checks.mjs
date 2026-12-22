// Two audio requests, two different tests. Run with Node.js 20+.
// No files, network, packages, or Plex installation are needed.

// A revision identifies one immutable snapshot. The caller supplies stable
// file, stream and analyzer IDs within one server and access boundary.
function cacheKey({ fileId, revision, stream, analyzer }) {
  const fields = [fileId, revision, stream, analyzer]
  if (fields.some(x => typeof x !== 'string' || !x.trim())) {
    throw new TypeError('Missing audio identity')
  }
  return JSON.stringify(fields)
}

function reuse(run, identify = cacheKey) {
  const jobs = new Map()
  return async function measure(item) {
    const key = identify(item)
    if (!jobs.has(key)) {
      // Store the promise before the analyzer starts so concurrent lookups share it.
      const job = Promise.resolve().then(() => run(item))
      jobs.set(key, job)
      // A failed scan can be retried. Keep successful results for this test run.
      job.catch(() => jobs.delete(key))
    }
    return jobs.get(key)
  }
}

// Input is one file's decoded, normalized mono samples, not WAV bytes.
// RMS uses 1.0 as its full-scale reference. Silence is -Infinity dBFS.
function levels(samples) {
  if (!(samples instanceof Float32Array) || !samples.length) {
    throw new TypeError('Expected nonempty decoded PCM')
  }
  let peak = 0, sum = 0
  for (const value of samples) {
    if (!Number.isFinite(value) || Math.abs(value) > 1) {
      throw new RangeError('Expected samples between -1 and 1')
    }
    peak = Math.max(peak, Math.abs(value))
    sum += value * value
  }
  return {
    peakDBFS: 20 * Math.log10(peak),
    rmsDBFS: 20 * Math.log10(Math.sqrt(sum / samples.length))
  }
}

function report(files) {
  return files.map(({ name, samples }) => {
    try {
      return { name, ...levels(samples) }
    } catch (error) {
      return { name, error: error.message }
    }
  })
}

async function main() {
  let passed = 0
  function check(label, ok) {
    if (!ok) throw new Error('FAIL ' + label)
    passed++
    console.log('PASS ' + label)
  }

  const first = Object.freeze({
    library: 'Studio', entry: 7, fileId: 'disk1:42',
    revision: 'r1', stream: 'audio:0', analyzer: 'v1'
  })
  const second = { ...first, library: 'Home', entry: 91 }
  let scans = 0
  const scan = () => { scans++; return -18 }
  const byLibrary = reuse(scan, item => JSON.stringify([item.library, cacheKey(item)]))
  const a = await byLibrary(first)
  const b = await byLibrary(second)
  check('Reproduced duplicate work despite matching results', a === b && scans === 2)

  scans = 0
  const shared = reuse(scan)
  const both = await Promise.all([shared(first), shared(second)])
  check('Concurrent entries share one scan', both.every(x => x === -18) && scans === 1)
  check('Completed result is reused', await shared(second) === -18 && scans === 1)
  for (const [field, value] of Object.entries({
    fileId: 'disk2:42', revision: 'r2', stream: 'audio:1', analyzer: 'v2'
  })) {
    const before = scans
    await shared({ ...first, [field]: value })
    check('New scan on changed ' + field, scans === before + 1)
  }
  const missing = await Promise.allSettled([shared({ ...first, revision: '' })])
  check('Unknown revision cannot hit the cache', missing[0].reason instanceof TypeError)
  let attempts = 0
  const retry = reuse(() => {
    if (++attempts === 1) throw new Error('temporary read failure')
    return -18
  })
  const failed = await Promise.allSettled([retry(first), retry(second)])
  check('One failed job reaches both callers', attempts === 1 &&
    failed.every(x => x.status === 'rejected' && x.reason.message === 'temporary read failure'))
  check('Next request retries the failed job', await retry(second) === -18 && attempts === 2)

  const quiet = new Float32Array([0, 0])
  const pulse = new Float32Array([-1, 0, 0, 0])
  const joined = levels(new Float32Array([...quiet, ...pulse]))
  check('Reproduced a false peak if the joined result is assigned to silence',
    joined.peakDBFS === 0 && levels(quiet).peakDBFS === -Infinity)
  const [silent, bad, signal, half] = report([
    { name: 'silence', samples: quiet },
    { name: 'empty', samples: new Float32Array() },
    { name: 'pulse', samples: pulse },
    { name: 'half', samples: new Float32Array([0.5, -0.5]) }
  ])
  check('Silence stays silent', silent.peakDBFS === -Infinity && silent.rmsDBFS === -Infinity)
  check('Bad input has its own error and the batch continues',
    bad.name === 'empty' && Boolean(bad.error) && signal.name === 'pulse' && !signal.error)
  check('Negative pulse reaches full-scale peak', signal.peakDBFS === 0)
  check('Pulse and half-scale tone have equal RMS but different peaks',
    Math.abs(signal.rmsDBFS + 6.020599913) < 1e-8 && half.rmsDBFS === signal.rmsDBFS &&
    half.peakDBFS === half.rmsDBFS && half.peakDBFS !== signal.peakDBFS)
  check('Invalid samples cannot contaminate another result',
    report([NaN, Infinity, 1.1].map(v => ({ name: 'bad', samples: new Float32Array([v]) })))
      .every(row => Boolean(row.error)))
  check('Original samples are unchanged', quiet.join() === '0,0' && pulse.join() === '-1,0,0,0')
  console.log(passed + ' checks passed.')
}

await main()
