import { describe, expect, it } from 'vitest';
import { diffRows } from '../src/app/diff';
import { parseRows } from '../src/app/parse';

describe('diffRows', () => {
  it('marks identical rows unchanged', () => {
    const rows = [{ q: 'a', a: '1' }];
    expect(diffRows(rows, rows, 'q')).toEqual([{ index: 0, before: rows[0], after: rows[0], changed: false }]);
  });

  it('marks a rewritten completion as changed when lengths match', () => {
    const d = diffRows([{ q: 'a', a: 'bad' }], [{ q: 'a', a: 'good' }], 'q');
    expect(d[0].changed).toBe(true);
    expect(d[0].after).toEqual({ q: 'a', a: 'good' });
  });

  it('shows a dropped row with after = null when lengths differ', () => {
    const before = [{ q: 'a', a: '1' }, { q: 'b', a: '2' }, { q: 'c', a: '3' }];
    const after = [{ q: 'a', a: '1' }, { q: 'c', a: '3 improved' }];
    const d = diffRows(before, after, 'q');
    expect(d.find((x) => x.before?.q === 'b')).toMatchObject({ after: null, changed: true });
    expect(d.find((x) => x.before?.q === 'c')).toMatchObject({ changed: true });
  });

  it('shows an added row with before = null', () => {
    const d = diffRows([{ q: 'a', a: '1' }], [{ q: 'a', a: '1' }, { q: 'new', a: 'x' }], 'q');
    expect(d.find((x) => x.after?.q === 'new')).toMatchObject({ before: null, changed: true });
  });

  it('returns an empty list when both sides are empty', () => {
    expect(diffRows([], [], 'q')).toEqual([]);
  });
});

describe('parseRows', () => {
  it('parses JSONL', () => {
    expect(parseRows('a.jsonl', '{"q":"1"}\n{"q":"2"}\n')).toEqual([{ q: '1' }, { q: '2' }]);
  });
  it('parses CSV with quoted commas', () => {
    expect(parseRows('a.csv', 'q,a\n"x, y",2\n')).toEqual([{ q: 'x, y', a: '2' }]);
  });
  it('parses a JSON array and stringifies non-string values', () => {
    expect(parseRows('a.json', '[{"q":1}]')).toEqual([{ q: '1' }]);
  });
  it('returns [] for unparseable content instead of throwing', () => {
    expect(parseRows('a.jsonl', 'not json')).toEqual([]);
  });
});
