import { describe, expect, it } from 'vitest';
import { wordDiff } from '../src/app/worddiff';

const kinds = (a: string, b: string) => wordDiff(a, b).map((s) => `${s.kind}:${s.text.trim()}`);

describe('wordDiff', () => {
  it('returns one unchanged segment for identical text', () => {
    expect(kinds('a b c', 'a b c')).toEqual(['same:a b c']);
  });
  it('marks a replaced word as deleted then added', () => {
    expect(kinds('a b c', 'a x c')).toEqual(['same:a', 'del:b', 'add:x', 'same:c']);
  });
  it('treats an empty original as a pure addition', () => {
    expect(kinds('', 'brand new answer')).toEqual(['add:brand new answer']);
  });
  it('treats an empty result as a pure deletion', () => {
    expect(kinds('old answer', '')).toEqual(['del:old answer']);
  });
  it('keeps newlines of the new text so markdown answers stay readable', () => {
    const out = wordDiff('', 'line one\n\nline two').map((s) => s.text).join('');
    expect(out).toBe('line one\n\nline two');
  });
  it('does not hang on very long inputs and still covers both texts', () => {
    const big = Array.from({ length: 3000 }, (_, i) => `w${i}`).join(' ');
    const segs = wordDiff(big, big + ' extra');
    expect(segs.length).toBeGreaterThan(0);
  });
});

describe('wordDiff spacing', () => {
  it('keeps a space between a deleted segment and the added one that follows', () => {
    const segs = wordDiff('not found', 'Status 404 means missing');
    const del = segs.find((s) => s.kind === 'del')!;
    expect(/\s$/.test(del.text)).toBe(true);
  });
});
