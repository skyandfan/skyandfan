# How to test audio analysis across libraries and files

Two media libraries point to the same recording. Should a second lookup rerun the analyzer? Now put two different recordings in one batch. Should they get the same reading?

The [Plex request](https://forums.plex.tv/t/reuse-loudness-analysis-for-the-same-physical-file-across-multiple-libraries/947487) asks for reuse across libraries. The [Audacity request](https://forum.audacityteam.org/t/im-trying-to-adjust-the-volume-levels-on-multiple-different-audio-files-how-can-i-check-the-decibel-levels-on-every-file-to-make-sure-theyre-all-similar/155253) asks for a reading for each separate file. The word *loudness* appears in both discussions. The tests need different evidence.

## Run the two counterexamples

Download [audio-checks.mjs](./audio-checks.mjs) and run it with Node.js 20 or later. The script uses generated samples and a simulated analyzer. It reads no files and makes no network requests.

```sh
node audio-checks.mjs
```

A successful run ends with `17 checks passed.` Two checks deliberately reproduce faulty behavior before testing the fixes. Change the implementation and run it again to see which checks fail.

## Can two libraries share one scan?

The mock analyzer returns the same number on every call. Count calls to tell the two designs apart.

| Scenario | Expected new calls | What it catches |
| --- | ---: | --- |
| Two concurrent entries for one unchanged stream | 1 in total | Both requests start work before the first finishes |
| Look up the same stream after completion | 0 | A cache scoped to one library or entry |
| Change the file identity, revision, stream or analyzer version | 1 per change | Stale data reused for a different input |
| Retry after a failed scan | 1 | An error cached permanently |

In `cacheKey`, try removing `stream` from the key. A different track will reuse the first result. The call-count test catches the mistake even when the returned values match.

The example assumes one trusted server, stable identifiers and a revision that changes with the file. Its in-memory cache lasts for one run. A production cache would also need eviction and an access boundary. The simulation cannot diagnose a particular Plex server.

[Run the Plex cache example with different inputs](https://findyou.cv/cases/plex-cache)

## How can two files have the same RMS but different peaks?

These decoded mono samples use 1.0 as the full-scale reference for both measurements. Values are rounded to two decimals.

| Samples | Peak (dBFS) | RMS (dBFS) |
| --- | ---: | ---: |
| `[0, 0]` | −∞ | −∞ |
| `[-1, 0, 0, 0]` | 0.00 | −6.02 |
| `[0.5, -0.5]` | −6.02 | −6.02 |

Both non-silent rows have a mean square of 0.25. Only the pulse reaches full scale. Joining the silence and pulse before measuring gives the combined track a peak of 0 dBFS. Assign that number to every input and a silent file suddenly looks as loud at its peak as the pulse.

These checks exercise decoded samples, preserve the inputs and isolate bad files. The in-memory value for a silent level is `-Infinity`. The separate web demo uses `null` for silence in JSON. Peak and RMS alone cannot establish equal perceived loudness. The [separate WAV file tests](https://findyou.cv/cases/audio-levels) also exercise malformed headers and truncated data.

I maintain [Ship by Sunday](https://findyou.cv/cases), where both case studies include the original discussions and downloadable test inputs.
