// Smoke test for the Adaption REST API. Run on YOUR machine: cd server && npm run smoke
// Reads ADAPTION_API_KEY from server/.env. Prints every response shape so we can confirm the real API.
import 'dotenv/config';

const BASE = 'https://api.prod.adaptionlabs.ai';
const KEY = process.env.ADAPTION_API_KEY;
if (!KEY || !KEY.startsWith('pt_live_')) {
  console.error('Set ADAPTION_API_KEY (starts with pt_live_) in server/.env first.');
  process.exit(1);
}
const H = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

const rows = [
  { instruction: 'how do i reset my pasword', response: 'click forgot password' },
  { instruction: 'how do i reset my pasword', response: 'click forgot password' },
  { instruction: 'What is a REST API?', response: '' },
  { instruction: 'Explain CSS grid', response: 'its a layout thing' },
  { instruction: 'Define recursion', response: 'a function that calls itself' },
  { instruction: 'what is git', response: 'version control' },
  { instruction: 'Explain HTTP status 404', response: 'not found' },
  { instruction: 'what is docker', response: 'containers' },
];
const body = rows.map((r) => JSON.stringify(r)).join('\n');

async function call(method: string, path: string, json?: unknown) {
  const res = await fetch(BASE + path, { method, headers: H, body: json ? JSON.stringify(json) : undefined });
  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = JSON.parse(text); } catch { /* raw */ }
  console.log(`\n${method} ${path} -> ${res.status}\n`, JSON.stringify(parsed, null, 2).slice(0, 1500));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parsed as any;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const created = await call('POST', '/api/v1/datasets', { source: { type: 'file', file_format: 'jsonl', name: 'tunekit-smoke' } });
const id: string = created.dataset_id;
const up = created.upload_instructions;
if (!up?.url) throw new Error('No upload_instructions.url in create response - paste this output to Claude');

const put = await fetch(up.url, { method: up.method || 'PUT', body });
console.log('\nPUT upload ->', put.status);
if (!put.ok) console.log(await put.text());

await call('POST', `/api/v1/datasets/${id}/upload/complete`, { file_size_bytes: Buffer.byteLength(body) });
for (let i = 0; i < 40; i++) {
  const s = await call('GET', `/api/v1/datasets/${id}/status`);
  if (s.status === 'failed') throw new Error('Import failed - paste this output to Claude');
  if (s.row_count !== null && s.row_count !== undefined) break;
  await sleep(2000);
}
await call('POST', `/api/v1/datasets/${id}/run`, { estimate: true, column_mapping: { prompt: 'instruction', completion: 'response' } });
await call('POST', `/api/v1/datasets/${id}/run`, {
  column_mapping: { prompt: 'instruction', completion: 'response' },
  job_specification: { idempotency_key: `smoke-${Date.now()}` },
});

const t0 = Date.now();
for (;;) {
  const s = await call('GET', `/api/v1/datasets/${id}/status`);
  if (['succeeded', 'failed'].includes(s.status)) break;
  if (Date.now() - t0 > 10 * 60_000) { console.log('Still running after 10 minutes - stopping.'); break; }
  await sleep(5000);
}
console.log(`\nRun took ~${Math.round((Date.now() - t0) / 1000)}s`);
await call('GET', `/api/v1/datasets/${id}/evaluation`);
const dl = await fetch(`${BASE}/api/v1/datasets/${id}/download?fileFormat=jsonl`, { headers: { Authorization: `Bearer ${KEY}` } });
const out = await dl.text();
console.log('\nDOWNLOAD ->', dl.status, '\n', out.slice(0, 1500));
console.log('\nDONE. Copy everything above and send it to Claude.');
