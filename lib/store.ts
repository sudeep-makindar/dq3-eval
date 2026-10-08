import { q, tx, type Stmt } from './db';
import type { QueueEvent, Score, Snapshot } from './types';

/**
 * All reads go through one cached snapshot (refreshed every ~1.5 s, served stale while it
 * refreshes, and kept if the database ever errors). Writes go straight to Postgres and
 * mark the cache stale so the next read is fresh.
 */
const TTL_MS = Number(process.env.CACHE_MS || 1500);
const MAX_STALE_MS = Number(process.env.MAX_STALE_MS || 20000);

let cache: { snap: Snapshot; at: number } | null = null;
let inflight: Promise<Snapshot> | null = null;

type R = Record<string, unknown>;
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function load(): Promise<Snapshot> {
  const [teams, members, r1, tracks, criteria, panels, queue, links, scores, events, roomNotes] = await Promise.all([
    q<R>('SELECT id, name, track, venue, size FROM teams ORDER BY id'),
    q<R>('SELECT team_id, name, role, reg, email, phone, college FROM members ORDER BY id'),
    q<R>('SELECT * FROM round1'),
    q<R>('SELECT code, title, pdf FROM tracks ORDER BY code'),
    q<R>('SELECT track, no, title, description, weight, kind FROM criteria ORDER BY track, no'),
    q<R>('SELECT id, name, room, password, is_open, paused, hidden, note FROM panels ORDER BY sort, id'),
    q<R>('SELECT team_id, panel_id FROM panel_teams ORDER BY panel_id, position'),
    q<R>('SELECT team_id, label, url FROM links ORDER BY team_id, label'),
    q<R>('SELECT id, ts, panel_id, evaluator, team_id, c1, c2, c3, c4, c5, c6, total, remarks FROM scores ORDER BY ts, id'),
    q<R>('SELECT ts, panel_id, team_id, action, by_name FROM queue_events ORDER BY ts'),
    q<R>("SELECT room, note FROM room_notes WHERE note <> ''"),
  ]);
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
  return {
    teams: teams.map((t) => ({ id: String(t.id), name: String(t.name), track: String(t.track), venue: String(t.venue), size: Number(t.size) })),
    members: members.map((m) => ({
      teamId: String(m.team_id), name: String(m.name), role: String(m.role), reg: String(m.reg),
      email: String(m.email), phone: String(m.phone), college: String(m.college),
    })),
    r1: r1.map((r) => ({ teamId: String(r.team_id), c: [r.c1, r.c2, r.c3, r.c4, r.c5, r.c6].map(n), total: n(r.total), ppt: String(r.ppt ?? '') })),
    tracks: tracks.map((t) => ({ code: String(t.code), title: String(t.title), pdf: String(t.pdf) })),
    criteria: criteria.map((c) => ({ track: String(c.track), no: Number(c.no), title: String(c.title), desc: String(c.description), weight: Number(c.weight), kind: String(c.kind) })),
    panels: panels.map((p) => ({
      id: String(p.id), name: String(p.name), venue: String(p.room), password: String(p.password), open: Boolean(p.is_open),
      paused: Boolean(p.paused), hidden: Boolean(p.hidden), note: String(p.note ?? ''),
      teams: queue.filter((x) => x.panel_id === p.id).map((x) => String(x.team_id)),
    })),
    links: links.map((l) => ({ teamId: String(l.team_id), label: String(l.label), url: String(l.url) })),
    scores: scores.map((s) => ({
      id: Number(s.id), ts: iso(s.ts), panel: String(s.panel_id), evaluator: String(s.evaluator), teamId: String(s.team_id),
      c: [s.c1, s.c2, s.c3, s.c4, s.c5, s.c6].map(Number), total: Number(s.total), remarks: String(s.remarks),
    })),
    events: events.map((e) => ({
      ts: iso(e.ts), panel: String(e.panel_id), teamId: String(e.team_id), action: String(e.action) as QueueEvent['action'], by: String(e.by_name),
    })),
    roomNotes: Object.fromEntries(roomNotes.map((r) => [String(r.room), String(r.note)])),
  };
}

function refresh(): Promise<Snapshot> {
  if (!inflight) {
    inflight = load()
      .then((snap) => {
        cache = { snap, at: Date.now() };
        return snap;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export async function getSnapshot(): Promise<Snapshot> {
  const age = cache ? Date.now() - cache.at : Infinity;
  if (cache && age < TTL_MS) return cache.snap;
  if (cache && age < MAX_STALE_MS) {
    refresh().catch((e) => console.error('background refresh failed:', e.message));
    return cache.snap;
  }
  try {
    return await refresh();
  } catch (e) {
    if (cache) {
      console.error('refresh failed, serving last good data:', (e as Error).message);
      return cache.snap;
    }
    throw e;
  }
}

/** Mark the cache stale after a write (the next read waits for fresh data). */
export function invalidate() {
  if (cache) cache.at = 0;
}

export async function appendScore(s: Score) {
  await q(
    `INSERT INTO scores (ts, panel_id, evaluator, team_id, c1, c2, c3, c4, c5, c6, total, remarks)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [s.ts, s.panel, s.evaluator, s.teamId, ...s.c, s.total, s.remarks],
  );
  invalidate();
}

export async function appendEvent(e: QueueEvent) {
  await q('INSERT INTO queue_events (ts, panel_id, team_id, action, by_name) VALUES ($1, $2, $3, $4, $5)', [e.ts, e.panel, e.teamId, e.action, e.by]);
  invalidate();
}

export async function runWrites(stmts: Stmt[]) {
  await tx(stmts);
  invalidate();
}
