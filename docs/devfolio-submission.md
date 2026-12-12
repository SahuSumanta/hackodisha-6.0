# Devfolio submission text (copy and paste)

Fill the placeholders in [brackets] before pasting.

## Project name
TuneKit

## Tagline
Fix your fine-tuning data, then see exactly what changed.

## Description
TuneKit is a web studio for cleaning instruction datasets. You upload a messy CSV, JSON or JSONL file, choose the prompt and answer columns, and TuneKit sends it to Adaption's Adaptive Data API. When the run finishes you get:

- the dataset's quality score before and after (in our real test run: 3.0, grade D, to 7.1, grade B, a 137 percent gain, on 8 rows),
- a word-level redline of every row, with removed text struck through and added text underlined, so you can check each change instead of trusting a score,
- a download of the improved dataset as JSONL.

## How we built it
- Angular 18 front end (standalone components, signals) on Netlify.
- Node and Express API on Render. It is a thin proxy: the Adaption key stays on the server, uploads are validated (type, size, row limit, malformed files), requests are rate-limited, and errors never leak internals.
- All Adaption-specific code sits in one client file. We tested it with 35 server tests and 34 web tests, written test-first.
- The redline is a word-level diff (longest common subsequence), tested separately.

## Security
We scanned the live site with ArgosX (free public-surface scan). First result: VibeScore 89/100, no critical findings and no exposed secrets, with one medium and four low findings, all missing security headers, plus four site-health notes. We fixed the headers (X-Frame-Options, Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), the heading order, and the missing page metadata, then re-scanned: [rescan score and result].
Note: the free scan covered the public front end only. The API on Render was not part of that scan. The API keeps the Adaption key server-side, validates uploads, rate-limits requests and sets security headers with Helmet.

## What we learned about the API (and handled)
- Dataset import is asynchronous: starting a run too early returns a conflict, so the server waits for the import to finish.
- Runs can take many minutes and the API reports no row-level progress, so the waiting page shows the real status plus a clearly labelled time estimate.
- Launch requests are rate-limited (HTTP 429), so we pass that through as a clear message.
- Adaption's output keeps the original columns and adds enhanced_prompt and enhanced_completion, so the results page reads those.

## Challenges
Working with a slow asynchronous job at hackathon speed, and a run that stayed queued for a long time during testing. We kept a real finished result in the app so the demo never depends on queue time.

## What's next
Side-by-side export presets for popular fine-tuning formats, bigger files, and saved history of runs.

## Links
- Live app: [Netlify address]
- Repo: [GitHub repo address]
- Demo video: [video link]

## Tracks to select
- Best Use of Adaption
- ArgosX Most Secure Build (scan, fix, re-scan done), only if Devfolio still lists it

## Fueler proof-of-work (after submitting)
Title: Built TuneKit for HackOdisha 6.0
Text: Built and deployed a web app that cleans fine-tuning datasets with Adaption's API and shows every change as a redline. Stack: Angular, Node, Express. Live: [Netlify address]. Code: [GitHub repo address].
