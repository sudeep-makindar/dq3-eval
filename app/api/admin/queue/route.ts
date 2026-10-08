import { setQueue, unassign } from '@/lib/admin';
import { getSnapshot, runWrites } from '@/lib/store';
import { isAdmin } from '@/lib/session';

/** { panelId, teams: [ids in order] } replaces a queue · { op: 'unassign', teamId } takes a team out of every queue */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const snap = await getSnapshot();
  const known = new Set(snap.teams.map((t) => t.id));
  if (body.op === 'unassign') {
    if (!known.has(body.teamId)) return Response.json({ error: 'No such team' }, { status: 400 });
    await runWrites(unassign(body.teamId));
    return Response.json({ ok: true });
  }
  if (!snap.panels.some((p) => p.id === body.panelId)) return Response.json({ error: 'No such panel' }, { status: 404 });
  if (!Array.isArray(body.teams) || !body.teams.every((id: unknown) => typeof id === 'string' && known.has(id))) {
    return Response.json({ error: 'Unknown team in the list' }, { status: 400 });
  }
  await runWrites(setQueue(body.panelId, body.teams));
  return Response.json({ ok: true });
}
