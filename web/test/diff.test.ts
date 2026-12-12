import { describe, expect, it } from 'vitest';
import { diffRows, summarize } from '../src/app/diff';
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

  it('pairs rows whose prompts differ only by case and punctuation', () => {
    const before = [{ q: 'what is a rest api', a: 'x' }, { q: 'dup', a: 'y' }, { q: 'dup', a: 'y' }];
    const after = [{ q: 'What is a REST API?', a: 'x improved' }, { q: 'dup', a: 'y' }];
    const d = diffRows(before, after, 'q');
    const hit = d.find((x) => x.before?.q === 'what is a rest api');
    expect(hit?.after?.q).toBe('What is a REST API?');
    expect(d.filter((x) => x.after === null)).toHaveLength(1);
    expect(d.filter((x) => x.before === null)).toHaveLength(0);
  });

  it('pairs a rephrased prompt by word overlap instead of reporting remove plus add', () => {
    const before = [{ q: 'how do i reset my password', a: 'click it' }, { q: 'junk', a: 'x' }];
    const after = [{ q: 'How can I reset my account password?', a: 'Open Settings and choose Reset password.' }];
    const d = diffRows(before, after, 'q');
    const hit = d.find((x) => x.before?.q === 'how do i reset my password');
    expect(hit?.after?.q).toBe('How can I reset my account password?');
    expect(d.find((x) => x.before?.q === 'junk')?.after).toBeNull();
    expect(d.filter((x) => x.before === null)).toHaveLength(0);
  });

  it('still reports a genuinely new row as added', () => {
    const d = diffRows([{ q: 'alpha beta', a: '1' }, { q: 'gamma', a: '2' }], [{ q: 'alpha beta', a: '1' }, { q: 'completely different zebra', a: '9' }, { q: 'x y z', a: '3' }], 'q');
    expect(d.filter((x) => x.before === null).length).toBeGreaterThan(0);
  });

  it('summarizes rewritten, removed and added rows', () => {
    const items = diffRows([{ q: 'a', a: '1' }, { q: 'b', a: '2' }], [{ q: 'a', a: '1 better' }, { q: 'a', a: '1 better' }, { q: 'c', a: '3' }], 'q');
    const s = summarize(items);
    expect(s.rewritten + s.removed + s.added + s.unchanged).toBe(items.length);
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

import { showEnhanced } from '../src/app/diff';

describe('showEnhanced (real Adaption output keeps originals and adds enhanced_* columns)', () => {
  const before = [{ instruction: 'Explain HTTP 404', response: 'not found' }];
  const raw = [{ instruction: 'Explain HTTP 404', response: 'not found', enhanced_prompt: '', enhanced_completion: '404 means the resource is missing.' }];

  it('shows the enhanced completion as the adapted answer and marks the row changed', () => {
    const items = showEnhanced(diffRows(before, raw, 'instruction'), 'instruction', 'response');
    expect(items[0].after).toEqual({ instruction: 'Explain HTTP 404', response: '404 means the resource is missing.' });
    expect(items[0].changed).toBe(true);
  });

  it('uses the enhanced prompt when present', () => {
    const r = [{ ...raw[0], enhanced_prompt: 'What does HTTP status 404 mean?' }];
    const items = showEnhanced(diffRows(before, r, 'instruction'), 'instruction', 'response');
    expect(items[0].after?.instruction).toBe('What does HTTP status 404 mean?');
  });

  it('falls back to the original when enhanced fields are empty, leaving the row unchanged', () => {
    const r = [{ instruction: 'Explain HTTP 404', response: 'not found', enhanced_prompt: '', enhanced_completion: '' }];
    const items = showEnhanced(diffRows(before, r, 'instruction'), 'instruction', 'response');
    expect(items[0].changed).toBe(false);
  });

  it('leaves removed rows (after = null) alone and handles outputs with no enhanced columns', () => {
    const plain = [{ instruction: 'Explain HTTP 404', response: 'x' }];
    const items = showEnhanced(diffRows(before, plain, 'instruction'), 'instruction', 'response');
    expect(items[0].after?.response).toBe('x');
    expect(showEnhanced([{ index: 0, before: before[0], after: null, changed: true }], 'instruction', 'response')[0].after).toBeNull();
  });
});
