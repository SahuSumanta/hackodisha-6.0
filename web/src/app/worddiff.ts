export type SegKind = 'same' | 'del' | 'add';
export interface Seg { kind: SegKind; text: string }

const MAX_TOKENS = 700;

/** Splits into words, each keeping its trailing whitespace so newlines survive. */
const tokenize = (s: string): string[] => s.match(/\S+\s*|\s+/g) ?? [];
const key = (t: string) => t.trim();

function push(out: Seg[], kind: SegKind, text: string) {
  const last = out[out.length - 1];
  if (last && last.kind === kind) last.text += text;
  else out.push({ kind, text });
}

/** Word-level diff (longest common subsequence). Past MAX_TOKENS it falls back to delete-all then add-all. */
export function wordDiff(before: string, after: string): Seg[] {
  return spaceOut(diffTokens(before, after));
}

/** A deleted run followed by anything must end in whitespace, or the two texts would touch on screen. */
function spaceOut(segs: Seg[]): Seg[] {
  return segs.map((s, i) => (s.kind === 'del' && i < segs.length - 1 && !/\s$/.test(s.text) ? { ...s, text: s.text + ' ' } : s));
}

function diffTokens(before: string, after: string): Seg[] {
  const a = tokenize(before);
  const b = tokenize(after);
  const out: Seg[] = [];
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) {
    if (before) push(out, 'del', before);
    if (after) push(out, 'add', after);
    return out;
  }
  const n = a.length, m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = key(a[i]) === key(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (key(a[i]) === key(b[j])) { push(out, 'same', b[j]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push(out, 'del', a[i]); i++; }
    else { push(out, 'add', b[j]); j++; }
  }
  while (i < n) push(out, 'del', a[i++]);
  while (j < m) push(out, 'add', b[j++]);
  return out;
}
