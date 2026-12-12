import { parse } from 'csv-parse/sync';

export const MAX_ROWS = 500;
export const MAX_BYTES = 2 * 1024 * 1024;

export type UploadCheck =
  | { ok: true; columns: string[]; rowCount: number }
  | { ok: false; error: string };

const fail = (error: string): UploadCheck => ({ ok: false, error });

function columnsOf(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
  return [...seen];
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateUpload(filename: string, buf: Buffer): UploadCheck {
  if (buf.byteLength > MAX_BYTES) return fail('File too large: the limit is 2 MB.');

  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'parquet') return fail('Parquet is not supported in this demo. Please use CSV, JSON or JSONL.');
  if (ext !== 'csv' && ext !== 'json' && ext !== 'jsonl') {
    return fail('Unsupported file type. Please upload a .csv, .json or .jsonl file.');
  }

  const text = buf.toString('utf8');
  let rows: Record<string, unknown>[];

  if (ext === 'csv') {
    try {
      rows = parse(text, { columns: true, skip_empty_lines: true, relax_column_count: true }) as Record<string, unknown>[];
    } catch {
      return fail('The CSV file could not be parsed.');
    }
  } else if (ext === 'jsonl') {
    rows = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === '') continue;
      try {
        const v: unknown = JSON.parse(lines[i]);
        if (!isPlainObject(v)) return fail(`Line ${i + 1} is not valid JSON.`);
        rows.push(v);
      } catch {
        return fail(`Line ${i + 1} is not valid JSON.`);
      }
    }
  } else {
    try {
      const v: unknown = JSON.parse(text);
      if (!Array.isArray(v) || !v.every(isPlainObject)) return fail('The JSON file must be an array of objects.');
      rows = v as Record<string, unknown>[];
    } catch {
      return fail('The JSON file could not be parsed.');
    }
  }

  if (rows.length === 0) return fail('The file has no data rows.');
  if (rows.length > MAX_ROWS) return fail(`Too many rows: the limit is ${MAX_ROWS} rows.`);
  return { ok: true, columns: columnsOf(rows), rowCount: rows.length };
}
