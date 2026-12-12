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

/**
 * Pairs original and adapted rows. Equal lengths: pair by position (the adaptation rewrote rows in place).
 * Different lengths (rows were dropped or added): pair by identical prompt text; unmatched originals are
 * shown as removed (after = null) and unmatched adapted rows as new (before = null).
 */
export function diffRows(before: Row[], after: Row[], promptCol: string): DiffItem[] {
  const out: DiffItem[] = [];
  if (before.length === after.length) {
    before.forEach((b, i) => out.push({ index: i, before: b, after: after[i], changed: !sameRow(b, after[i]) }));
    return out;
  }

  const used = new Set<number>();
  const byPrompt = new Map<string, number[]>();
  after.forEach((a, i) => {
    const key = a[promptCol] ?? '';
    byPrompt.set(key, [...(byPrompt.get(key) ?? []), i]);
  });

  for (const b of before) {
    const candidates = byPrompt.get(b[promptCol] ?? '') ?? [];
    const hit = candidates.find((i) => !used.has(i));
    if (hit === undefined) {
      out.push({ index: out.length, before: b, after: null, changed: true });
    } else {
      used.add(hit);
      out.push({ index: out.length, before: b, after: after[hit], changed: !sameRow(b, after[hit]) });
    }
  }
  after.forEach((a, i) => {
    if (!used.has(i)) out.push({ index: out.length, before: null, after: a, changed: true });
  });
  return out;
}
