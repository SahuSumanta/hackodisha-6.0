# TuneKit — Design (short)

Date: 2026-12-12. Hackathon: HackOdisha 6.0, ends 13 Dec 12:00 PM IST. Target submission: by 11:00 AM IST.

## Intent
A web studio where a developer uploads a messy instruction/response dataset, runs Adaption's Adaptive Data on it, sees measurable before/after quality plus a row-by-row diff, and exports a fine-tuning-ready file. A real developer tool, not an LLM wrapper.

## Prize targets
- Adaption "Best Use of Adaption" (main). Open prize. ArgosX "Most Secure Build" (deploy, scan, fix, show score).
- Not targeted: Prune (unclear product), Gnani, Cyberwave. Fueler: publish the project as proof of work after submission.

## Goals
- Working deployed demo of: upload -> run -> progress -> evaluation -> diff -> download.
- Deep use of Adaption's evaluate step (score deltas shown clearly).
- Clean, polished UI; 2-minute demo video; README.

## Non-goals
- Accounts/auth, multi-user history, training models, Gnani voice, Prune.
- Large files: cap at a few hundred rows.

## Anti-goals
- A thin upload/download wrapper with no visible before/after insight.
- Exposing the Adaption API key in the browser.

## Constraints
- ~13 hours total. Builder is strong in Angular/TypeScript, a beginner in Python.
- Adaption is REST + Bearer key (`pt_live_...`); formats csv/json/jsonl/parquet; run needs column_mapping with a "prompt" key. Run duration is UNVERIFIED: smoke-test first.
- Judging criteria and rules on AI-written code are unverified.

## Approaches considered
1. **Angular + Node/Express proxy calling Adaption REST (chosen).** Plays to the builder's strengths, keeps the key server-side, easy deploy.
2. Angular + Python FastAPI using the official `adaption` SDK. Closer to docs but adds a language the builder is still learning. Fallback only if REST lacks something.
3. Single Angular app calling Adaption directly. Rejected: leaks the key.
Builder picked idea A (TuneKit); the approach above is my call.

## Design
- **Frontend (Angular):** Upload page (drag-drop, column mapping for prompt/completion) -> Run page (status polling) -> Results page (quality score before/after, side-by-side row diff, download button).
- **Backend (Express/TypeScript):** `POST /api/datasets` (upload), `POST /api/datasets/:id/run`, `GET /api/datasets/:id/status`, `GET /api/datasets/:id/evaluation`, `GET /api/datasets/:id/download`. Thin proxy to Adaption; key in env var; file size and row limits; basic rate limit and input validation (for the ArgosX scan).
- **Demo data:** a small deliberately messy instruction dataset prepared by us.
- **Deploy:** Vercel/Render, then ArgosX scan and fixes.

## Left to the builder
Exact UI styling, diff rendering library, polling interval, error copy.
