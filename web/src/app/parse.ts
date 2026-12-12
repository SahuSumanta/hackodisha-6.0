import Papa from 'papaparse';
import type { Row } from './diff';

const toRow = (o: Record<string, unknown>): Row =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)]));

/** Parses CSV / JSONL / JSON text into rows. Never throws: unparseable input yields []. */
export function parseRows(filename: string, text: string): Row[] {
  try {
    const ext = filename.toLowerCase().split('.').pop();
    if (ext === 'csv') {
      const res = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: true });
      return res.data.map(toRow);
    }
    if (ext === 'jsonl') {
      return text
        .split(/\r?\n/)
        .filter((l) => l.trim() !== '')
        .map((l) => toRow(JSON.parse(l) as Record<string, unknown>));
    }
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? v.map((o) => toRow(o as Record<string, unknown>)) : [];
  } catch {
    return [];
  }
}
