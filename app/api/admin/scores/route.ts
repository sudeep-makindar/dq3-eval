import { adminScore, clearTeamScores, deleteSubmission } from '@/lib/admin';
import { getSnapshot, runWrites } from '@/lib/store';
import { isAdmin } from '@/lib/session';
import { trackWeights, weightedTotal } from '@/lib/score';

/**
 * { op: 'delete', id }            remove one submission (team falls back to its previous one)
 * { op: 'clear', teamId }         remove all submissions (team is unscored, back in its queue)
 * { op: 'set', teamId, c, remarks } admin correction = new latest submission
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const snap = await getSnapshot();
  if (body.op === 'delete') {
    if (!snap.scores.some((s) => s.id === body.id)) return Response.json({ error: 'No such submission' }, { status: 404 });
    await runWrites(deleteSubmission(Number(body.id)));
    return Response.json({ ok: true });
  }
  const team = snap.teams.find((t) => t.id === body.teamId);
  if (!team) return Response.json({ error: 'No such team' }, { status: 400 });
  if (body.op === 'clear') {
    await runWrites(clearTeamScores(body.teamId));
    return Response.json({ ok: true });
  }
  if (body.op === 'set') {
    const c = body.c;
    if (!Array.isArray(c) || c.length !== 6 || !c.every((v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10)) {
      return Response.json({ error: 'Give every criterion a mark from 0 to 10.' }, { status: 400 });
    }
    const panel = snap.panels.find((p) => p.teams.includes(body.teamId))?.id ?? 'ADMIN';
    await runWrites(adminScore(body.teamId, c, weightedTotal(c, trackWeights(snap.criteria, team.track)), String(body.remarks ?? '').slice(0, 1000), panel));
    return Response.json({ ok: true });
  }
  return Response.json({ error: 'Bad op' }, { status: 400 });
}
