# Recount weekly software requests

How much of a trend comes from a single community? This Node.js script recalculates the source breakdown in [Ship by Sunday’s weekly field notes](https://findyou.cv/research) and lets you take one source out of the sample. I work on Ship by Sunday.

## One example

Of the 544 public posts in the [week ending December 18, 2026](https://findyou.cv/research/2026-12-18), 36 titles mentioned CSV or TSV. GitHub contributed 33 of them (91.7%). Across the full sample, GitHub accounted for 221 posts (40.6%). The three other matches came from Airtable, Make and a photography forum.

A person considering an import tool should read those three discussions before assuming that an export request in a software repository represents a spreadsheet user's problem.

## Run the check

Use Node.js 20 or newer. Download [recount.mjs](./recount.mjs) and run it in the folder where you saved it. No dependencies, tokens or sign-in are required.

```sh
node recount.mjs 2026-12-18
node recount.mjs 2026-12-18 GitHub
```

For an offline run, save the [JSON snapshot](https://findyou.cv/research/2026-12-18.json) as `week.json` and pass the filename.

```sh
node recount.mjs week.json
node recount.mjs week.json GitHub
```

The script verifies the seven-day window, unique HTTPS source links and the format labels on each row. It lists the leading source for each format and its share of both the group and the full sample. It never fetches the individual threads.

## Check what the counts mean

- Each row is a public post after URL and title deduplication. A single author can have more than one post.
- Labels come from case-insensitive matches in post titles. A title mentioning both CSV and PDF counts in both groups. Each post counts only once toward the sample size.
- The publisher groups all GitHub repositories under one source. Changing the mix of sources changes the apparent demand.
- The JSON supplies the label definitions and each post’s URL, publication time and categories. It omits post bodies, author profiles and full titles. Open a sample of links to check the classifications. The script counts published labels and cannot verify the original title text independently.
- A public request is evidence of a task. It does not establish a unique buyer, market size or willingness to pay.

For spreadsheet analysis, use the [CSV download](https://findyou.cv/research/2026-12-18.csv). Later studies have their own dated links in the [RSS feed](https://findyou.cv/research.xml).

## From a title match to a test

Two people can mention the same file format and need opposite behavior. In [two audio requests](./audio/), one person wants two library entries to share a result. The other needs each recording measured separately. Run the examples to see how the distinction changes the test.
