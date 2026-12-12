// All Adaption-specific knowledge lives in this file. The key is read from the environment on every
// call and is never included in an error message.
import { randomUUID } from 'node:crypto';

const BASE = 'https://api.prod.adaptionlabs.ai';

export type FileFormat = 'csv' | 'json' | 'jsonl' | 'parquet';
export type RunState = 'pending' | 'running' | 'succeeded' | 'failed';
export type EvalStatus = RunState | 'skipped';

export class AdaptionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'AdaptionError';
  }
}

export interface Status {
  state: RunState;
  percent: number | null;
  processedRows: number | null;
  totalRows: number | null;
  message?: string;
}

export interface Quality {
  scoreBefore: number;
  scoreAfter: number;
  gradeBefore: string;
  gradeAfter: string;
  improvementPercent: number;
  percentileAfter: number | null;
}

export interface Evaluation {
  status: EvalStatus;
  quality: Quality | null;
}

function apiKey(): string {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new AdaptionError(401, 'ADAPTION_API_KEY is not configured');
  return key;
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new AdaptionError(res.status, `Adaption ${method} ${path.split('?')[0]} failed (${res.status})`);
  return res;
}

export function formatFromFilename(filename: string): FileFormat {
  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'csv' || ext === 'json' || ext === 'jsonl' || ext === 'parquet') return ext;
  throw new AdaptionError(400, `Unsupported file type: .${ext}`);
}

export async function uploadDataset(file: Buffer, filename: string): Promise<{ datasetId: string }> {
  const created = (await (
    await request('POST', '/api/v1/datasets', {
      source: { type: 'file', file_format: formatFromFilename(filename), name: filename },
    })
  ).json()) as { dataset_id: string; upload_instructions?: { method?: string; url: string } };

  const instr = created.upload_instructions;
  if (!instr?.url) throw new AdaptionError(502, 'Adaption did not return upload instructions');

  const put = await fetch(instr.url, { method: instr.method || 'PUT', body: new Uint8Array(file) });
  if (!put.ok) throw new AdaptionError(502, `Upload to storage failed (${put.status})`);

  await request('POST', `/api/v1/datasets/${created.dataset_id}/upload/complete`, {
    file_size_bytes: file.byteLength,
  });
  return { datasetId: created.dataset_id };
}

export async function startRun(
  datasetId: string,
  mapping: { prompt: string; completion?: string },
): Promise<{ runId: string | null; estimatedCredits?: number; estimatedMinutes?: number }> {
  const res = (await (
    await request('POST', `/api/v1/datasets/${datasetId}/run`, {
      column_mapping: mapping,
      job_specification: { idempotency_key: randomUUID() },
    })
  ).json()) as { run_id?: string | null; estimatedCreditsConsumed?: number; estimatedMinutes?: number };
  return { runId: res.run_id ?? null, estimatedCredits: res.estimatedCreditsConsumed, estimatedMinutes: res.estimatedMinutes };
}

export async function getStatus(datasetId: string): Promise<Status> {
  const s = (await (await request('GET', `/api/v1/datasets/${datasetId}/status`)).json()) as {
    status: RunState;
    progress?: { percent: number; processed_rows: number; total_rows: number } | null;
    error_data?: { message?: string } | null;
  };
  return {
    state: s.status,
    percent: s.progress?.percent ?? null,
    processedRows: s.progress?.processed_rows ?? null,
    totalRows: s.progress?.total_rows ?? null,
    message: s.error_data?.message,
  };
}

export async function getEvaluation(datasetId: string): Promise<Evaluation> {
  const e = (await (await request('GET', `/api/v1/datasets/${datasetId}/evaluation`)).json()) as {
    status: EvalStatus;
    quality?: {
      score_before: number;
      score_after: number;
      grade_before: string;
      grade_after: string;
      improvement_percent: number;
      percentile_after?: number | null;
    } | null;
  };
  const q = e.quality;
  return {
    status: e.status,
    quality: q
      ? {
          scoreBefore: q.score_before,
          scoreAfter: q.score_after,
          gradeBefore: q.grade_before,
          gradeAfter: q.grade_after,
          improvementPercent: q.improvement_percent,
          percentileAfter: q.percentile_after ?? null,
        }
      : null,
  };
}

export async function downloadResult(datasetId: string, format: FileFormat = 'jsonl'): Promise<Buffer> {
  const res = await request('GET', `/api/v1/datasets/${datasetId}/download?fileFormat=${format}`);
  return Buffer.from(await res.arrayBuffer());
}
