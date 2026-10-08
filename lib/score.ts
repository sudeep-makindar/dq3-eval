import type { Criterion } from './types';

/** Round 2 total out of 100: each 0–10 mark scaled by its criterion's weight (%), to one decimal. */
export const weightedTotal = (c: (number | null)[], weights: number[]) =>
  Math.round(c.reduce<number>((a, v, i) => a + (v ?? 0) * (weights[i] ?? 0), 0)) / 10;

/** A track's six criterion weights, in criterion order. */
export const trackWeights = (criteria: Criterion[], track: string) =>
  criteria.filter((c) => c.track === track).sort((a, b) => a.no - b.no).map((c) => c.weight);
