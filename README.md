# TuneKit

Upload a messy instruction dataset, let [Adaption](https://adaptionlabs.ai) improve it, and see exactly what changed:
a before/after quality score, a row-by-row diff, and a download of the improved data.
Built for HackOdisha 6.0 (Adaption track).

## How Adaption is used
TuneKit's Express API is a thin, validated proxy to Adaption's Adaptive Data REST API:
create dataset -> upload -> run (with column mapping) -> poll status -> **evaluation** (quality score before/after) -> download.
The Angular app turns that into a visual diff, so you can judge the improvement instead of trusting a number.

## Run locally
```bash
# 1. API
cd server
cp .env.example .env        # put your Adaption key in ADAPTION_API_KEY (never commit .env)
npm install
npm run smoke               # optional: proves your key + the real API flow work
npm run dev                 # http://localhost:3000

# 2. Web (new terminal)
cd web
npm install
npm start                   # http://localhost:4200
```
Click **Try the messy demo dataset**. No key yet? Run `npx tsx scripts/mock-api.ts` in `server/` instead of `npm run dev` to rehearse with fake results.

## Tests
`cd server && npm test` (API client, validation, routes) and `cd web && npm test` (diff and parsing logic).

## Security notes
- The Adaption key lives only in the server environment; it is never sent to the browser or included in error responses.
- Uploads: .csv/.json/.jsonl only, max 2 MB and 500 rows, validated before anything is sent upstream.
- Dataset ids are validated; rate limiting (30 requests/min/IP), helmet headers and a locked-down CORS origin are enabled.

## Deploy
- API: any Node host (Render/Railway). Start command `npm start`; set `ADAPTION_API_KEY` and `FRONTEND_ORIGIN` (the web URL).
- Web: `cd web && npm run build`, publish `dist/web/browser` (Vercel/Netlify). Before building, set the API URL in `web/public/config.js`.

## Limits
Demo-scale (500 rows). Adaption's run time depends on dataset size. Parquet is not accepted in this demo.
