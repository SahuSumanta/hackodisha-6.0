import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/adaptionClient', async () => {
  class AdaptionError extends Error {
    constructor(public status: number, message: string) {
      super(message);
      this.name = 'AdaptionError';
    }
  }
  return {
    AdaptionError,
    uploadDataset: vi.fn(),
    startRun: vi.fn(),
    getStatus: vi.fn(),
    getEvaluation: vi.fn(),
    downloadResult: vi.fn(),
  };
});

import * as client from '../src/adaptionClient';
import { createApp } from '../src/app';

const app = createApp({ frontendOrigin: 'http://localhost:4200' });
const m = client as unknown as Record<string, ReturnType<typeof vi.fn>> & { AdaptionError: new (s: number, m: string) => Error };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADAPTION_API_KEY = 'pt_live_SECRET123';
});

describe('POST /api/datasets', () => {
  it('uploads a valid file and returns columns and rowCount', async () => {
    m.uploadDataset.mockResolvedValue({ datasetId: 'abc123' });
    const res = await request(app).post('/api/datasets').attach('file', Buffer.from('q,a\n1,2\n'), 'x.csv');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ datasetId: 'abc123', columns: ['q', 'a'], rowCount: 1 });
  });

  it('rejects an empty file with 400 and never calls Adaption', async () => {
    const res = await request(app).post('/api/datasets').attach('file', Buffer.from(''), 'x.csv');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no data rows/);
    expect(m.uploadDataset).not.toHaveBeenCalled();
  });

  it('rejects a request with no file', async () => {
    const res = await request(app).post('/api/datasets');
    expect(res.status).toBe(400);
  });

  it('rejects an oversized upload with a readable message', async () => {
    const res = await request(app).post('/api/datasets').attach('file', Buffer.alloc(3 * 1024 * 1024, 'a'), 'x.csv');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/2 MB/);
  });

  it('maps an Adaption 401 to a generic 502 that never leaks the key', async () => {
    m.uploadDataset.mockRejectedValue(new m.AdaptionError(401, 'Adaption POST failed with pt_live_SECRET123'));
    const res = await request(app).post('/api/datasets').attach('file', Buffer.from('q\n1\n'), 'x.csv');
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('pt_live_SECRET123');
  });
});

describe('dataset routes', () => {
  it('rejects a malformed dataset id before calling Adaption', async () => {
    const res = await request(app).get('/api/datasets/..%2Fadmin/status');
    expect(res.status).toBe(400);
    expect(m.getStatus).not.toHaveBeenCalled();
  });

  it('run requires a prompt column', async () => {
    const res = await request(app).post('/api/datasets/abc123/run').send({});
    expect(res.status).toBe(400);
  });

  it('run starts and returns 202', async () => {
    m.startRun.mockResolvedValue({ runId: 'r1' });
    const res = await request(app).post('/api/datasets/abc123/run').send({ prompt: 'q', completion: 'a' });
    expect(res.status).toBe(202);
    expect(m.startRun).toHaveBeenCalledWith('abc123', { prompt: 'q', completion: 'a' });
  });

  it('status and evaluation pass through', async () => {
    m.getStatus.mockResolvedValue({ state: 'running', percent: 10, processedRows: 1, totalRows: 10 });
    m.getEvaluation.mockResolvedValue({ status: 'succeeded', quality: null });
    expect((await request(app).get('/api/datasets/abc123/status')).body.state).toBe('running');
    expect((await request(app).get('/api/datasets/abc123/evaluation')).body.status).toBe('succeeded');
  });

  it('download returns an attachment', async () => {
    m.downloadResult.mockResolvedValue(Buffer.from('{"a":1}\n'));
    const res = await request(app).get('/api/datasets/abc123/download?format=jsonl');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.body.toString()).toBe('{"a":1}\n');
  });

  it('maps an upstream 404 to 404', async () => {
    m.getStatus.mockRejectedValue(new m.AdaptionError(404, 'missing'));
    expect((await request(app).get('/api/datasets/abc123/status')).status).toBe(404);
  });
});
