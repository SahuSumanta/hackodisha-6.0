import { describe, expect, it } from 'vitest';
import { MAX_BYTES, MAX_ROWS, validateUpload } from '../src/validate';

const buf = (s: string) => Buffer.from(s);

describe('validateUpload', () => {
  it('accepts a 3-row CSV and reports columns', () => {
    const r = validateUpload('a.csv', buf('q,a\n1,2\n3,4\n5,6\n'));
    expect(r).toEqual({ ok: true, columns: ['q', 'a'], rowCount: 3 });
  });

  it('accepts JSONL and reports columns', () => {
    const r = validateUpload('a.jsonl', buf('{"instruction":"x","response":"y"}\n{"instruction":"z","response":"w"}\n'));
    expect(r).toEqual({ ok: true, columns: ['instruction', 'response'], rowCount: 2 });
  });

  it('accepts a JSON array of objects', () => {
    const r = validateUpload('a.json', buf('[{"p":"1"},{"p":"2"}]'));
    expect(r).toEqual({ ok: true, columns: ['p'], rowCount: 2 });
  });

  it('rejects an empty file', () => {
    expect(validateUpload('a.csv', buf(''))).toEqual({ ok: false, error: 'The file has no data rows.' });
  });

  it('rejects a CSV with only a header', () => {
    expect(validateUpload('a.csv', buf('q,a\n'))).toEqual({ ok: false, error: 'The file has no data rows.' });
  });

  it('rejects more than the row cap', () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => `{"p":"${i}"}`).join('\n');
    const r = validateUpload('a.jsonl', buf(rows));
    expect(r).toEqual({ ok: false, error: `Too many rows: the limit is ${MAX_ROWS} rows.` });
  });

  it('rejects a file over the byte cap', () => {
    const r = validateUpload('a.csv', Buffer.alloc(MAX_BYTES + 1, 'a'));
    expect(r).toEqual({ ok: false, error: 'File too large: the limit is 2 MB.' });
  });

  it('rejects an unsupported extension', () => {
    const r = validateUpload('notes.txt', buf('hello'));
    expect(r.ok).toBe(false);
  });

  it('rejects parquet in this demo', () => {
    const r = validateUpload('a.parquet', buf('PAR1'));
    expect(r.ok).toBe(false);
  });

  it('rejects malformed JSONL and names the line', () => {
    const r = validateUpload('a.jsonl', buf('{"p":"1"}\nnot json\n'));
    expect(r).toEqual({ ok: false, error: 'Line 2 is not valid JSON.' });
  });

  it('rejects JSON that is not an array of objects', () => {
    expect(validateUpload('a.json', buf('{"p":1}')).ok).toBe(false);
  });
});
