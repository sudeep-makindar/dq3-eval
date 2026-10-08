import { latestScores, panelQueue } from './queue';
import type { Snapshot } from './types';

/** Shapes sent to the browser. Panel passwords never leave the server. */

export function panelView(snap: Snapshot, panelId: string) {
  const panel = snap.panels.find((p) => p.id === panelId);
  if (!panel) return null;
  const scored = latestScores(snap.scores);
  const q = panelQueue(panel, scored, snap.events);
  const teamName = new Map(snap.teams.map((t) => [t.id, t]));
  const row = (id: string) => ({
    id,
    name: teamName.get(id)?.name ?? '(unknown team)',
    track: teamName.get(id)?.track ?? '',
    status: q.status.get(id) ?? 'waiting',
    total: scored.get(id)?.total ?? null,
    absences: q.strikes(id),
  });
  // queue order first (now, next, waiting, absent at the back), then no-shows, then finished teams
  const done = panel.teams.filter((id) => scored.has(id));
  return {
    panel: { id: panel.id, name: panel.name, venue: panel.venue, open: panel.open, paused: panel.paused, note: panel.note },
    current: q.current,
    done: q.done,
    total: q.total,
    queue: [...q.order, ...q.noShow, ...done].map(row),
    allTeams: snap.teams.map((t) => ({
      id: t.id, name: t.name, track: t.track, venue: t.venue, scored: scored.has(t.id),
    })),
  };
}

export function teamView(snap: Snapshot, teamId: string) {
  const team = snap.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const score = latestScores(snap.scores).get(teamId) ?? null;
  return {
    team,
    members: snap.members.filter((m) => m.teamId === teamId),
    r1: snap.r1.find((r) => r.teamId === teamId) ?? null,
    links: snap.links.filter((l) => l.teamId === teamId),
    track: snap.tracks.find((t) => t.code === team.track) ?? { code: team.track, title: '', pdf: '' },
    criteria: snap.criteria.filter((c) => c.track === team.track).sort((a, b) => a.no - b.no),
    score,
    panel: snap.panels.find((p) => p.teams.includes(teamId))?.id ?? null,
  };
}

/** "AB3 201" → "201" (the room number is the last group of digits). */
const ROOM = (venue: string) => venue.match(/(\d+)\s*$/)?.[1] ?? '';

/** Admin: every panel with its live queue + passwords, and teams that are in no queue. */
export function adminView(snap: Snapshot) {
  const scored = latestScores(snap.scores);
  const teams = new Map(snap.teams.map((t) => [t.id, t]));
  const queued = new Set(snap.panels.flatMap((p) => p.teams));
  return {
    panels: snap.panels.map((p) => {
      const q = panelQueue(p, scored, snap.events);
      return {
        id: p.id, name: p.name, room: p.venue, open: p.open, password: p.password, paused: p.paused, hidden: p.hidden, note: p.note, done: q.done, total: q.total,
        queue: p.teams.map((id) => ({
          id, name: teams.get(id)?.name ?? '?', track: teams.get(id)?.track ?? '', seat: teams.get(id)?.venue ?? '',
          status: q.status.get(id) ?? 'waiting', total: scored.get(id)?.total ?? null,
        })),
      };
    }),
    unassigned: snap.teams.filter((t) => !queued.has(t.id)).map((t) => ({ id: t.id, name: t.name, track: t.track, seat: t.venue, scored: scored.has(t.id) })),
    teams: snap.teams.map((t) => ({ id: t.id, name: t.name, track: t.track })),
    rooms: [...new Set([...snap.teams.map((t) => t.venue), ...snap.panels.map((p) => p.venue)])].sort(),
    stats: { scored: scored.size, teams: snap.teams.length, submissions: snap.scores.length, links: snap.links.length },
    live: liveStats(snap, scored),
    sheet: scoreSheet(snap, scored),
    history: [...snap.scores].reverse(),
    roomNotes: snap.roomNotes,
    criteria: Object.fromEntries(snap.tracks.map((t) => [t.code, snap.criteria.filter((c) => c.track === t.code).sort((a, b) => a.no - b.no)])),
  };
}

export function boardView(snap: Snapshot, room: string) {
  const scored = latestScores(snap.scores);
  const teams = new Map(snap.teams.map((t) => [t.id, t]));
  const card = (id: string | null) =>
    id ? { id, name: teams.get(id)?.name ?? '', track: teams.get(id)?.track ?? '' } : null;
  const panels = snap.panels
    .filter((p) => ROOM(p.venue) === room && !p.hidden)
    .map((p) => {
      const q = panelQueue(p, scored, snap.events);
      return {
        id: p.id,
        name: p.name,
        open: p.open,
        paused: p.paused,
        note: p.note,
        current: card(q.current),
        next: card(q.next),
        done: q.done,
        total: q.total,
      };
    });
  const venue = snap.panels.find((p) => ROOM(p.venue) === room)?.venue ?? `AB3 ${room}`;
  return { venue, panels, note: snap.roomNotes[venue] ?? '' };
}

type Scored = ReturnType<typeof latestScores>;

/** Live progress: overall, per panel, per track, per room. */
function liveStats(snap: Snapshot, scored: Scored) {
  const absentNow = snap.panels.reduce((n, p) => {
    const q = panelQueue(p, scored, snap.events);
    return n + [...q.status.values()].filter((s) => s === 'absent' || s === 'noshow').length;
  }, 0);
  const panelOf = new Map(snap.panels.flatMap((p) => p.teams.map((id) => [id, p] as const)));
  const group = (key: (t: Snapshot['teams'][number]) => string) => {
    const m = new Map<string, { key: string; done: number; total: number }>();
    for (const t of snap.teams) {
      const k = key(t);
      const g = m.get(k) ?? { key: k, done: 0, total: 0 };
      g.total++;
      if (scored.has(t.id)) g.done++;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
  };
  const totals = [...scored.values()].map((s) => s.total);
  return {
    scored: scored.size,
    teams: snap.teams.length,
    absentNow,
    openPanels: snap.panels.filter((p) => p.open).length,
    panelsTotal: snap.panels.length,
    avgTotal: totals.length ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : null,
    lastScoredAt: snap.scores.length ? snap.scores[snap.scores.length - 1].ts : null,
    perPanel: snap.panels.filter((p) => !p.hidden).map((p) => {
      const q = panelQueue(p, scored, snap.events);
      return { id: p.id, name: p.name, room: p.venue, open: p.open, paused: p.paused, done: q.done, total: q.total, current: q.current };
    }),
    perTrack: group((t) => t.track),
    perRoom: group((t) => panelOf.get(t.id)?.venue ?? 'Not in a queue'),
  };
}

/** One row per team: Round 1 total + latest Round 2 submission (the final sheet). */
function scoreSheet(snap: Snapshot, scored: Scored) {
  const panelOf = new Map(snap.panels.flatMap((p) => p.teams.map((id) => [id, p] as const)));
  const r1 = new Map(snap.r1.map((r) => [r.teamId, r]));
  const count = new Map<string, number>();
  for (const s of snap.scores) count.set(s.teamId, (count.get(s.teamId) ?? 0) + 1);
  return snap.teams.map((t) => ({
    id: t.id, name: t.name, track: t.track,
    panel: panelOf.get(t.id)?.name ?? '', room: panelOf.get(t.id)?.venue ?? '',
    r1: r1.get(t.id)?.total ?? null,
    score: scored.get(t.id) ?? null,
    submissions: count.get(t.id) ?? 0,
  }));
}
