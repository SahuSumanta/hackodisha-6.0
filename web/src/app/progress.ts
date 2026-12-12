/** Adaption reports no live percentage, so the run page shows a time-based estimate that never claims completion. */
export function estimatedPercent(elapsedSec: number, estimatedMinutes: number | null): number {
  const total = estimatedMinutes && estimatedMinutes > 0 ? estimatedMinutes * 60 : 600;
  const p = 95 * (1 - Math.exp((-1.8 * elapsedSec) / total));
  return Math.min(95, Math.max(3, p));
}

export function remainingLabel(elapsedSec: number, estimatedMinutes: number | null): string {
  if (!estimatedMinutes || estimatedMinutes <= 0) return 'Adaption is working…';
  const left = estimatedMinutes * 60 - elapsedSec;
  if (left <= 0) return 'Taking a little longer than estimated';
  return `About ${Math.ceil(left / 60)} min remaining`;
}

/** Real percent when Adaption reports one above zero, otherwise the time-based estimate. */
export function displayPercent(real: number | null | undefined, elapsedSec: number, estimatedMinutes: number | null): number {
  return real && real > 0 ? real : estimatedPercent(elapsedSec, estimatedMinutes);
}

export function progressLabel(
  s: { percent: number | null; processedRows: number | null; totalRows: number | null } | null,
  elapsedSec: number,
  estimatedMinutes: number | null,
): string {
  if (!s || !s.percent || s.percent <= 0) return remainingLabel(elapsedSec, estimatedMinutes);
  return `${s.processedRows ?? 0} of ${s.totalRows ?? '?'} rows · ${Math.round(s.percent)}%`;
}
