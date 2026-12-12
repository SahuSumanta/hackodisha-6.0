import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdaptionError,
  downloadResult,
  getEvaluation,
  getStatus,
  startRun,
  uploadDataset,
} from '../src/adaptionClient';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.ADAPTION_API_KEY = 'test-key';
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('adaptionClient', () => {
  it('getStatus maps a running response with progress', async () => {
    fetchMock.mockResolvedValue(
      json({ dataset_id: 'd1', status: 'running', progress: { percent: 40, processed_rows: 4, total_rows: 10 } }),
    );
    const s = await getStatus('d1');
    expect(s).toEqual({ state: 'running', percent: 40, processedRows: 4, totalRows: 10, rowCount: null, message: undefined });
  });

  it('passes through the awaiting_input state Adaption reports after import', async () => {
    fetchMock.mockResolvedValue(json({ dataset_id: 'd1', status: 'awaiting_input', row_count: 8, progress: null, error_data: null }));
    const s = await getStatus('d1');
    expect(s.state).toBe('awaiting_input');
    expect(s.rowCount).toBe(8);
  });

  it('sends the bearer key', async () => {
    fetchMock.mockResolvedValue(json({ dataset_id: 'd1', status: 'pending', progress: null }));
    await getStatus('d1');
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
  });

  it('throws AdaptionError carrying the upstream status on 401', async () => {
    fetchMock.mockResolvedValue(json({ message: 'bad key' }, 401));
    await expect(getStatus('d1')).rejects.toMatchObject({ name: 'AdaptionError', status: 401 });
    await expect(getStatus('d1')).rejects.toBeInstanceOf(AdaptionError);
  });

  it('throws AdaptionError when the key is not configured', async () => {
    delete process.env.ADAPTION_API_KEY;
    await expect(getStatus('d1')).rejects.toBeInstanceOf(AdaptionError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('getEvaluation maps quality scores', async () => {
    fetchMock.mockResolvedValue(
      json({
        dataset_id: 'd1',
        status: 'succeeded',
        quality: { score_before: 3.2, score_after: 7.9, grade_before: 'D', grade_after: 'B', improvement_percent: 146.9, percentile_after: 81 },
      }),
    );
    const e = await getEvaluation('d1');
    expect(e.status).toBe('succeeded');
    expect(e.quality).toEqual({
      scoreBefore: 3.2, scoreAfter: 7.9, gradeBefore: 'D', gradeAfter: 'B', improvementPercent: 146.9, percentileAfter: 81,
    });
  });

  it('getEvaluation returns null quality until complete', async () => {
    fetchMock.mockResolvedValue(json({ dataset_id: 'd1', status: 'running', quality: null }));
    expect((await getEvaluation('d1')).quality).toBeNull();
  });

  const uploadMocks = () =>
    fetchMock
      .mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'pending', upload_instructions: { method: 'PUT', url: 'https://s3.example/up', s3_key: 'k' } }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'pending' }));

  it('uploadDataset creates, PUTs the bytes, completes, then waits for the import row count', async () => {
    uploadMocks()
      .mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'pending', row_count: null, progress: null }))
      .mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'pending', row_count: 8, progress: null }));
    const out = await uploadDataset(Buffer.from('{"a":1}\n'), 'my data.jsonl', { pollMs: 1, timeoutMs: 1000 });
    expect(out).toEqual({ datasetId: 'd9' });
    const [create, put, complete, st1, st2] = fetchMock.mock.calls;
    expect(String(create[0])).toBe('https://api.prod.adaptionlabs.ai/api/v1/datasets');
    expect(JSON.parse((create[1] as RequestInit).body as string)).toEqual({
      source: { type: 'file', file_format: 'jsonl', name: 'my data.jsonl' },
    });
    expect(String(put[0])).toBe('https://s3.example/up');
    expect((put[1] as RequestInit).method).toBe('PUT');
    expect(String(complete[0])).toBe('https://api.prod.adaptionlabs.ai/api/v1/datasets/d9/upload/complete');
    expect(JSON.parse((complete[1] as RequestInit).body as string)).toEqual({ file_size_bytes: 8 });
    expect(String(st1[0])).toContain('/api/v1/datasets/d9/status');
    expect(String(st2[0])).toContain('/api/v1/datasets/d9/status');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('uploadDataset throws when the import fails', async () => {
    uploadMocks().mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'failed', row_count: null, error_data: { message: 'bad file' } }));
    await expect(uploadDataset(Buffer.from('x'), 'a.csv', { pollMs: 1, timeoutMs: 1000 })).rejects.toMatchObject({ name: 'AdaptionError', status: 502 });
  });

  it('uploadDataset times out if the import never produces a row count', async () => {
    uploadMocks();
    fetchMock.mockImplementation(() => Promise.resolve(json({ dataset_id: 'd9', status: 'pending', row_count: null, progress: null })));
    await expect(uploadDataset(Buffer.from('x'), 'a.csv', { pollMs: 1, timeoutMs: 20 })).rejects.toMatchObject({ name: 'AdaptionError', status: 504 });
  });

  it('uploadDataset fails clearly when the S3 PUT fails', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ dataset_id: 'd9', status: 'pending', upload_instructions: { method: 'PUT', url: 'https://s3.example/up', s3_key: 'k' } }))
      .mockResolvedValueOnce(new Response('denied', { status: 403 }));
    await expect(uploadDataset(Buffer.from('x'), 'a.csv')).rejects.toBeInstanceOf(AdaptionError);
  });

  it('startRun sends the column mapping and an idempotency key', async () => {
    fetchMock.mockResolvedValue(json({ estimate: false, estimatedCreditsConsumed: 12, estimatedMinutes: 3, run_id: 'r1' }));
    const out = await startRun('d1', { prompt: 'instruction', completion: 'response' });
    expect(out).toEqual({ runId: 'r1', estimatedCredits: 12, estimatedMinutes: 3 });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.column_mapping).toEqual({ prompt: 'instruction', completion: 'response' });
    expect(typeof body.job_specification.idempotency_key).toBe('string');
  });

  it('downloadResult returns the raw bytes', async () => {
    fetchMock.mockResolvedValue(new Response(Buffer.from('hello'), { status: 200 }));
    const buf = await downloadResult('d1', 'jsonl');
    expect(buf.toString()).toBe('hello');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/datasets/d1/download?fileFormat=jsonl');
  });
});
