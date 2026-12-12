export type Row = Record<string, string>;

export interface DiffItem {
  index: number;
  before: Row | null;
  after: Row | null;
  changed: boolean;
}

const sameRow = (a: Row, b: Row): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? '') !== (b[k] ?? '')) return false;
  return true;
};

const norm = (s: string): string =>
  s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const tokens = (s: string): Set<string> => new Set(norm(s).split(' ').filter(Boolean));

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

const FUZZY_MIN = 0.5;

/**
 * Pairs original and adapted rows. Equal lengths: pair by position (the adaptation rewrote rows in place).
 * Different lengths (rows were dropped or added): pair by exact prompt, then by normalised prompt (case and
 * punctuation ignored), then by best word overlap (rephrased prompts). Unmatched originals are shown as removed
 * (after = null) and unmatched adapted rows as new (before = null).
 */
export function diffRows(before: Row[], after: Row[], promptCol: string): DiffItem[] {
  const out: DiffItem[] = [];
  if (before.length === after.length) {
    before.forEach((b, i) => out.push({ index: i, before: b, after: after[i], changed: !sameRow(b, after[i]) }));
    return out;
  }

  const pairedWith: (number | null)[] = before.map(() => null);
  const used = new Set<number>();
  const prompt = (r: Row) => r[promptCol] ?? '';

  const pass = (score: (b: Row, a: Row) => number, min: number) => {
    before.forEach((b, bi) => {
      if (pairedWith[bi] !== null) return;
      let best = -1;
      let bestScore = min - 1e-9;
      after.forEach((a, ai) => {
        if (used.has(ai)) return;
        const sc = score(b, a);
        if (sc > bestScore) { bestScore = sc; best = ai; }
      });
      if (best >= 0) { pairedWith[bi] = best; used.add(best); }
    });
  };

  pass((b, a) => (prompt(b) === prompt(a) ? 1 : 0), 1);
  pass((b, a) => (norm(prompt(b)) === norm(prompt(a)) ? 1 : 0), 1);
  pass((b, a) => jaccard(tokens(prompt(b)), tokens(prompt(a))), FUZZY_MIN);

  before.forEach((b, bi) => {
    const ai = pairedWith[bi];
    if (ai === null) out.push({ index: out.length, before: b, after: null, changed: true });
    else out.push({ index: out.length, before: b, after: after[ai], changed: !sameRow(b, after[ai]) });
  });
  after.forEach((a, i) => {
    if (!used.has(i)) out.push({ index: out.length, before: null, after: a, changed: true });
  });
  return out;
}

export interface DiffSummary { rewritten: number; removed: number; added: number; unchanged: number }

export function summarize(items: DiffItem[]): DiffSummary {
  const s: DiffSummary = { rewritten: 0, removed: 0, added: 0, unchanged: 0 };
  for (const i of items) {
    if (i.before && !i.after) s.removed++;
    else if (!i.before && i.after) s.added++;
    else if (i.changed) s.rewritten++;
    else s.unchanged++;
  }
  return s;
}

/**
 * Adaption's output keeps the original columns and adds `enhanced_prompt` / `enhanced_completion`.
 * Replaces each adapted row with what the user should see: the enhanced value when present, else the original.
 */
export function showEnhanced(items: DiffItem[], promptCol: string, completionCol: string): DiffItem[] {
  return items.map((it) => {
    if (!it.after) return it;
    const a = it.after;
    const shown: Row = { ...a };
    if (a['enhanced_prompt']) shown[promptCol] = a['enhanced_prompt'];
    if (a['enhanced_completion']) shown[completionCol] = a['enhanced_completion'];
    delete shown['enhanced_prompt'];
    delete shown['enhanced_completion'];
    return { ...it, after: shown, changed: it.before ? !sameRow(it.before, shown) : true };
  });
}
