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
  });
  // queue order first (now, next, waiting, absent at the back), then finished teams
  const done = panel.teams.filter((id) => scored.has(id));
  return {
    panel: { id: panel.id, name: panel.name, venue: panel.venue, open: panel.open },
    current: q.current,
    done: q.done,
    total: q.total,
    queue: [...q.order, ...done].map(row),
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
        id: p.id, name: p.name, room: p.venue, open: p.open, password: p.password, done: q.done, total: q.total,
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
  };
}

export function boardView(snap: Snapshot, room: string) {
  const scored = latestScores(snap.scores);
  const teams = new Map(snap.teams.map((t) => [t.id, t]));
  const card = (id: string | null) =>
    id ? { id, name: teams.get(id)?.name ?? '', track: teams.get(id)?.track ?? '' } : null;
  const panels = snap.panels
    .filter((p) => ROOM(p.venue) === room)
    .map((p) => {
      const q = panelQueue(p, scored, snap.events);
      return {
        id: p.id,
        name: p.name,
        open: p.open,
        current: card(q.current),
        next: card(q.next),
        done: q.done,
        total: q.total,
      };
    });
  const venue = snap.panels.find((p) => ROOM(p.venue) === room)?.venue ?? `AB3 ${room}`;
  return { venue, panels };
}
