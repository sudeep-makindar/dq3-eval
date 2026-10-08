import { csvCell } from '@/lib/admin';
import { latestScores } from '@/lib/queue';
import { getSnapshot } from '@/lib/store';
import { isAdmin } from '@/lib/session';

/** ?what=scores (latest per team, one row per team) · ?what=history (every submission) */
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response('Not logged in', { status: 401 });
  const what = new URL(req.url).searchParams.get('what') ?? 'scores';
  const snap = await getSnapshot();
  const teams = new Map(snap.teams.map((t) => [t.id, t]));
  const r1 = new Map(snap.r1.map((r) => [r.teamId, r]));
  const queuePanel = new Map(snap.panels.flatMap((p) => p.teams.map((id) => [id, p.id] as const)));
  let rows: unknown[][];
  if (what === 'history') {
    rows = [['Submitted At', 'Panel', 'Evaluator', 'Team ID', 'Team Name', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'Total', 'Remarks'],
      ...snap.scores.map((s) => [s.ts, s.panel, s.evaluator, s.teamId, teams.get(s.teamId)?.name, ...s.c, s.total, s.remarks])];
  } else {
    const latest = latestScores(snap.scores);
    rows = [['Team ID', 'Team Name', 'Track', 'Queue Panel', 'R1 Total', 'R2 C1', 'R2 C2', 'R2 C3', 'R2 C4', 'R2 C5', 'R2 C6', 'R2 Total', 'Scored By', 'Scored At', 'Remarks'],
      ...snap.teams.map((t) => {
        const s = latest.get(t.id);
        return [t.id, t.name, t.track, queuePanel.get(t.id) ?? '', r1.get(t.id)?.total ?? '', ...(s ? s.c : ['', '', '', '', '', '']),
          s?.total ?? '', s ? `${s.evaluator} (${s.panel})` : '', s?.ts ?? '', s?.remarks ?? ''];
      })];
  }
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
  return new Response('﻿' + csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="dq3-round2-${what}.csv"`, 'Cache-Control': 'no-store' },
  });
}
