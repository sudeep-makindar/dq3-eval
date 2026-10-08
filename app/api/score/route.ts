import { appendScore, getSnapshot } from '@/lib/store';
import { getSession } from '@/lib/session';
import { trackWeights, weightedTotal } from '@/lib/score';

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { teamId, c, remarks } = await req.json().catch(() => ({}));
  const snap = await getSnapshot();
  const team = snap.teams.find((t) => t.id === teamId);
  if (!team) return Response.json({ error: 'No such team' }, { status: 400 });
  if (!Array.isArray(c) || c.length !== 6 || !c.every((v) => Number.isInteger(v) && v >= 0 && v <= 10)) {
    return Response.json({ error: 'Give every criterion a mark from 0 to 10.' }, { status: 400 });
  }
  const score = {
    ts: new Date().toISOString(), panel: s.panel, evaluator: s.name, teamId,
    c, total: weightedTotal(c, trackWeights(snap.criteria, team.track)), remarks: String(remarks ?? '').slice(0, 1000),
  };
  await appendScore(score);
  return Response.json({ ok: true, score });
}
