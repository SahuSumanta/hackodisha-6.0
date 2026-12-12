import { describe, expect, it } from 'vitest';
import { estimatedPercent, remainingLabel } from '../src/app/progress';

describe('estimatedPercent', () => {
  it('starts above zero so the bar is visible', () => {
    expect(estimatedPercent(0, 11)).toBeGreaterThanOrEqual(3);
  });
  it('rises with elapsed time', () => {
    expect(estimatedPercent(300, 11)).toBeGreaterThan(estimatedPercent(60, 11));
  });
  it('never reaches 100 before the run is actually done', () => {
    expect(estimatedPercent(100000, 11)).toBeLessThanOrEqual(95);
  });
  it('still moves slowly when no estimate is known', () => {
    expect(estimatedPercent(120, null)).toBeGreaterThan(estimatedPercent(10, null));
  });
});

describe('remainingLabel', () => {
  it('shows minutes remaining while inside the estimate', () => {
    expect(remainingLabel(60, 11)).toBe('About 10 min remaining');
  });
  it('switches to a reassuring message once past the estimate', () => {
    expect(remainingLabel(11 * 60 + 30, 11)).toBe('Taking a little longer than estimated');
  });
  it('handles an unknown estimate', () => {
    expect(remainingLabel(30, null)).toBe('Adaption is working…');
  });
});

import { displayPercent, progressLabel } from '../src/app/progress';

describe('real progress that stays at zero', () => {
  it('uses the real percent once it is above zero', () => {
    expect(displayPercent(40, 600, 11)).toBe(40);
  });
  it('falls back to the estimate when Adaption reports null or 0', () => {
    expect(displayPercent(null, 300, 11)).toBe(estimatedPercent(300, 11));
    expect(displayPercent(0, 300, 11)).toBe(estimatedPercent(300, 11));
  });
  it('shows rows only when real progress is above zero', () => {
    expect(progressLabel({ percent: 0, processedRows: 0, totalRows: 36 }, 60, 11)).toBe('About 10 min remaining');
    expect(progressLabel({ percent: 50, processedRows: 18, totalRows: 36 }, 60, 11)).toBe('18 of 36 rows · 50%');
    expect(progressLabel(null, 60, 11)).toBe('About 10 min remaining');
  });
});
