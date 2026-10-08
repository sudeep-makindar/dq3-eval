// Creates the tables (db/schema.sql) and loads data/seed.json into the database.
//   npm run db:setup              tables + teams, members, Round 1, tracks, criteria (refreshed every run);
//                                 panels and queues only if there are no panels yet
//   npm run db:setup -- --panels  also replace panels + queues with the defaults from seed.json
// Scores, queue events and links are never touched.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
for (const line of fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const { q, tx } = await import('../lib/db.ts');

type Seed = {
  teams: { id: string; name: string; track: string; venue: string; size: number }[];
  members: { teamId: string; name: string; role: string; reg: string; email: string; phone: string; college: string }[];
  r1: { teamId: string; c: (number | null)[]; total: number | null; ppt: string }[];
  tracks: { code: string; title: string; pdf: string }[];
  criteria: { track: string; no: number; title: string; desc: string }[];
  panels: { id: string; venue: string; teams: string[]; password: string }[];
};
const seed: Seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'seed.json'), 'utf8'));

/** One multi-row INSERT with numbered placeholders. */
function insert(table: string, cols: string[], rows: unknown[][], conflict: string) {
  const params: unknown[] = [];
  const values = rows.map((r) => `(${r.map((v) => (params.push(v), `$${params.length}`)).join(', ')})`).join(',\n');
  return { text: `INSERT INTO ${table} (${cols.join(', ')}) VALUES ${values} ${conflict}`, params };
}

const t0 = Date.now();
for (const stmt of fs.readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8').split(/;\s*$/m).map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) {
  await q(stmt);
}

const upd = (cols: string[]) => `DO UPDATE SET ${cols.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`;
await tx([
  insert('teams', ['id', 'name', 'track', 'venue', 'size'], seed.teams.map((t) => [t.id, t.name, t.track, t.venue, t.size]), `ON CONFLICT (id) ${upd(['name', 'track', 'venue', 'size'])}`),
  { text: 'DELETE FROM members' },
  insert('members', ['team_id', 'name', 'role', 'reg', 'email', 'phone', 'college'], seed.members.map((m) => [m.teamId, m.name, m.role, m.reg, m.email, m.phone, m.college]), ''),
  insert('round1', ['team_id', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'total', 'ppt'], seed.r1.map((r) => [r.teamId, ...r.c, r.total, r.ppt]), `ON CONFLICT (team_id) ${upd(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'total', 'ppt'])}`),
  insert('tracks', ['code', 'title', 'pdf'], seed.tracks.map((t) => [t.code, t.title, t.pdf]), `ON CONFLICT (code) ${upd(['title', 'pdf'])}`),
  insert('criteria', ['track', 'no', 'title', 'description'], seed.criteria.map((c) => [c.track, c.no, c.title, c.desc]), `ON CONFLICT (track, no) ${upd(['title', 'description'])}`),
]);

const [{ n }] = await q<{ n: number }>('SELECT count(*)::int AS n FROM panels');
if (n === 0 || process.argv.includes('--panels')) {
  await tx([
    { text: 'DELETE FROM panel_teams' },
    { text: 'DELETE FROM panels' },
    insert('panels', ['id', 'name', 'room', 'password', 'is_open', 'sort'], seed.panels.map((p, i) => [p.id, `Panel ${p.id.slice(1)}`, p.venue, p.password, true, i + 1]), ''),
    insert('panel_teams', ['team_id', 'panel_id', 'position'], seed.panels.flatMap((p) => p.teams.map((id, i) => [id, p.id, i + 1])), ''),
  ]);
  console.log(`Panels: loaded ${seed.panels.length} default panels`);
} else {
  console.log(`Panels: kept the existing ${n} panels (use --panels to replace them)`);
}

const counts = await q<{ t: string; n: number }>(`
  SELECT 'teams' t, count(*)::int n FROM teams UNION ALL SELECT 'members', count(*)::int FROM members
  UNION ALL SELECT 'round1', count(*)::int FROM round1 UNION ALL SELECT 'criteria', count(*)::int FROM criteria
  UNION ALL SELECT 'panels', count(*)::int FROM panels UNION ALL SELECT 'queued teams', count(*)::int FROM panel_teams
  UNION ALL SELECT 'scores', count(*)::int FROM scores`);
console.log(counts.map((c) => `${c.t} ${c.n}`).join(' · '), `· ${Date.now() - t0} ms`);

process.exit(0); // the embedded test database would otherwise keep Node running
