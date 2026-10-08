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
 * A panel's live queue. Teams are called in the panel's order; a scored team is done;
 * a team marked absent drops to the back (in the order they were marked) until it is
 * scored or marked back.
 */
export function panelQueue(panel: Panel, scored: Map<string, Score>, events: QueueEvent[]) {
  const absentAt = new Map<string, string>();
  for (const e of [...events].filter((e) => e.panel === panel.id).sort((a, b) => a.ts.localeCompare(b.ts))) {
    if (e.action === 'ABSENT') absentAt.set(e.teamId, e.ts);
    else absentAt.delete(e.teamId);
  }
  const pending = panel.teams.filter((id) => !scored.has(id));
  const present = pending.filter((id) => !absentAt.has(id));
  const absent = pending.filter((id) => absentAt.has(id)).sort((a, b) => absentAt.get(a)!.localeCompare(absentAt.get(b)!));
  const order = [...present, ...absent];

  const status = new Map<string, TeamStatus>();
  for (const id of panel.teams) status.set(id, scored.has(id) ? 'done' : absentAt.has(id) ? 'absent' : 'waiting');
  if (order[0]) status.set(order[0], 'current');
  if (order[1]) status.set(order[1], 'next');

  return {
    order,
    current: order[0] ?? null,
    next: order[1] ?? null,
    later: order.slice(2),
    done: panel.teams.length - pending.length,
    total: panel.teams.length,
    status,
  };
}
