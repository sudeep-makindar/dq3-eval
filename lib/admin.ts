import crypto from 'node:crypto';
import type { Stmt } from './db';
import type { Snapshot } from './types';

/** Admin changes, each returned as statements run in one transaction (all-or-nothing). */

const WORDS = ['tiger', 'mango', 'comet', 'pixel', 'falcon', 'nova', 'cobra', 'lotus', 'orbit', 'rocket', 'ember', 'zephyr'];
export const newPassword = () => `${WORDS[crypto.randomInt(WORDS.length)]}${crypto.randomInt(1000, 10000)}`;

export function createPanel(snap: Snapshot, input: { name?: string; room: string }): { stmts: Stmt[]; id: string } {
  let i = snap.panels.length + 1;
  while (snap.panels.some((p) => p.id === `P${i}`)) i++;
  const id = `P${i}`;
  return {
    id,
    stmts: [{
      text: `INSERT INTO panels (id, name, room, password, is_open, sort)
             VALUES ($1, $2, $3, $4, true, (SELECT coalesce(max(sort), 0) + 1 FROM panels))`,
      params: [id, input.name?.trim() || `Panel ${i}`, input.room.trim(), newPassword()],
    }],
  };
}

export function updatePanel(id: string, patch: { name?: string; room?: string; open?: boolean; password?: string; paused?: boolean; hidden?: boolean; note?: string }): Stmt[] {
  const sets: string[] = [];
  const params: unknown[] = [id];
  const add = (col: string, v: unknown) => { params.push(v); sets.push(`${col} = $${params.length}`); };
  if (patch.name !== undefined) add('name', patch.name.trim());
  if (patch.room !== undefined) add('room', patch.room.trim());
  if (patch.open !== undefined) add('is_open', !!patch.open);
  if (patch.password !== undefined) add('password', patch.password.trim() || newPassword());
  if (patch.paused !== undefined) add('paused', !!patch.paused);
  if (patch.hidden !== undefined) add('hidden', !!patch.hidden);
  if (patch.note !== undefined) add('note', String(patch.note).trim().slice(0, 140));
  return sets.length ? [{ text: `UPDATE panels SET ${sets.join(', ')} WHERE id = $1`, params }] : [];
}

/** Pause/resume or hide/show every panel, or only the panels in one room. */
export function bulkPanels(patch: { paused?: boolean; hidden?: boolean }, room?: string): Stmt[] {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (patch.paused !== undefined) { params.push(!!patch.paused); sets.push(`paused = $${params.length}`); }
  if (patch.hidden !== undefined) { params.push(!!patch.hidden); sets.push(`hidden = $${params.length}`); }
  if (!sets.length) return [];
  if (room) params.push(room);
  return [{ text: `UPDATE panels SET ${sets.join(', ')}${room ? ` WHERE room = $${params.length}` : ''}`, params }];
}

/** A message across one room's board; empty clears it. */
export const roomNote = (room: string, note: string): Stmt[] => [{
  text: 'INSERT INTO room_notes (room, note) VALUES ($1, $2) ON CONFLICT (room) DO UPDATE SET note = EXCLUDED.note',
  params: [room.trim(), note.trim().slice(0, 200)],
}];

/** Deleting a panel puts its teams back in the "not in any queue" pool. Scores are kept. */
export const deletePanel = (id: string): Stmt[] => [{ text: 'DELETE FROM panels WHERE id = $1', params: [id] }];

/**
 * Replace a panel's whole queue with `teamIds` in that order. Covers reorder, add, remove,
 * and moving a team in from another panel (any room): a team is only ever in one queue.
 */
export function setQueue(panelId: string, teamIds: string[]): Stmt[] {
  const ids = [...new Set(teamIds)];
  const stmts: Stmt[] = [{ text: 'DELETE FROM panel_teams WHERE panel_id = $1', params: [panelId] }];
  if (ids.length) {
    stmts.push({ text: 'DELETE FROM panel_teams WHERE team_id = ANY($1::text[])', params: [ids] });
    const params: unknown[] = [panelId];
    const values = ids.map((id, i) => (params.push(id, i + 1), `($${params.length - 1}, $1, $${params.length})`));
    stmts.push({ text: `INSERT INTO panel_teams (team_id, panel_id, position) VALUES ${values.join(', ')}`, params });
  }
  return stmts;
}

export const unassign = (teamId: string): Stmt[] => [{ text: 'DELETE FROM panel_teams WHERE team_id = $1', params: [teamId] }];

/** CSV with a "Team ID" column first; every other column is a link label (GitHub, Final PPT, …). */
export function parseLinksCsv(text: string, knownTeams: Set<string>) {
  let rows = parseCsv(text);
  // no header row (first line already "DQ3-001,https://…")? then every link is a GitHub link
  const headerless = rows.length > 0 && rows[0].slice(1).some((c) => /^https?:\/\//i.test(c.trim()));
  const head = headerless ? ['Team ID', ...Array(Math.max(...rows.map((r) => r.length))).fill('GitHub')] : rows[0].map((h) => h.trim());
  if (!headerless) rows = rows.slice(1);
  if (!rows.length) throw new Error('No team rows found in the CSV');
  const links: { teamId: string; label: string; url: string }[] = [];
  const unknown: string[] = [];
  for (const r of rows) {
    const m = (r[0] ?? '').match(/(\d{1,3})\s*$/);
    if (!m) continue;
    const teamId = `DQ3-${String(Number(m[1])).padStart(3, '0')}`;
    if (!knownTeams.has(teamId)) { unknown.push(r[0]); continue; }
    r.slice(1).forEach((cell, i) => {
      const url = cell.trim();
      if (/^https?:\/\//i.test(url) && head[i + 1]) links.push({ teamId, label: head[i + 1], url });
    });
  }
  return { links, unknown };
}

export function linkStmts(links: { teamId: string; label: string; url: string }[], replace: boolean): Stmt[] {
  const stmts: Stmt[] = replace ? [{ text: 'DELETE FROM links' }] : [];
  if (links.length) {
    const params: unknown[] = [];
    const values = links.map((l) => (params.push(l.teamId, l.label, l.url), `($${params.length - 2}, $${params.length - 1}, $${params.length})`));
    stmts.push({ text: `INSERT INTO links (team_id, label, url) VALUES ${values.join(', ')} ON CONFLICT (team_id, label) DO UPDATE SET url = EXCLUDED.url`, params });
  }
  return stmts;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// ---------- score corrections ----------
/** Delete one submission. The team falls back to its previous submission, or to "not scored". */
export const deleteSubmission = (id: number): Stmt[] => [{ text: 'DELETE FROM scores WHERE id = $1', params: [id] }];

/** Delete every submission for a team: it becomes unscored and returns to its panel's queue. */
export const clearTeamScores = (teamId: string): Stmt[] => [{ text: 'DELETE FROM scores WHERE team_id = $1', params: [teamId] }];

/** Admin correction: a new submission that becomes the team's latest (history keeps the old ones). */
export function adminScore(teamId: string, c: number[], total: number, remarks: string, panelId: string): Stmt[] {
  return [{
    text: `INSERT INTO scores (ts, panel_id, evaluator, team_id, c1, c2, c3, c4, c5, c6, total, remarks)
           VALUES (now(), $1, 'ADMIN (correction)', $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    params: [panelId, teamId, ...c, total, remarks],
  }];
}
