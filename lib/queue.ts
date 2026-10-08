import type { Panel, QueueEvent, Score, TeamStatus } from './types';

/** Latest score per team (a panel may re-submit; the newest row wins). */
export function latestScores(scores: Score[]): Map<string, Score> {
  const m = new Map<string, Score>();
  for (const s of scores) {
    const prev = m.get(s.teamId);
    if (!prev || s.ts > prev.ts || (s.ts === prev.ts && (s.id ?? 0) >= (prev.id ?? 0))) m.set(s.teamId, s);
  }
  return m;
}

/**
 * A panel's live queue. Teams are called in the panel's order; a scored team is done.
 * Marked absent once, a team drops to the back (in the order they were marked) and is called again at the end.
 * Marked absent a second time, it is a no-show and leaves the calling order. "Back in queue" clears both.
 */
export function panelQueue(panel: Panel, scored: Map<string, Score>, events: QueueEvent[]) {
  const absences = new Map<string, { n: number; ts: string }>();
  for (const e of [...events].filter((e) => e.panel === panel.id).sort((a, b) => a.ts.localeCompare(b.ts))) {
    if (e.action === 'ABSENT') absences.set(e.teamId, { n: (absences.get(e.teamId)?.n ?? 0) + 1, ts: e.ts });
    else absences.delete(e.teamId);
  }
  const strikes = (id: string) => absences.get(id)?.n ?? 0;
  const pending = panel.teams.filter((id) => !scored.has(id));
  const present = pending.filter((id) => strikes(id) === 0);
  const absent = pending.filter((id) => strikes(id) === 1).sort((a, b) => absences.get(a)!.ts.localeCompare(absences.get(b)!.ts));
  const noShow = pending.filter((id) => strikes(id) >= 2);
  const order = [...present, ...absent];

  const status = new Map<string, TeamStatus>();
  for (const id of panel.teams) status.set(id, scored.has(id) ? 'done' : strikes(id) >= 2 ? 'noshow' : strikes(id) === 1 ? 'absent' : 'waiting');
  if (order[0]) status.set(order[0], 'current');
  if (order[1]) status.set(order[1], 'next');

  return {
    order,
    current: order[0] ?? null,
    next: order[1] ?? null,
    later: order.slice(2),
    noShow,
    strikes,
    done: panel.teams.length - pending.length,
    total: panel.teams.length,
    status,
  };
}
