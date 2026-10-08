import { createPanel, deletePanel, updatePanel } from '@/lib/admin';
import { getSnapshot, runWrites } from '@/lib/store';
import { isAdmin } from '@/lib/session';

/** { op: 'create', name?, room } | { op: 'update', id, name?, room?, open?, password? } | { op: 'delete', id } */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const snap = await getSnapshot();
  if (body.op === 'create') {
    if (!body.room?.trim()) return Response.json({ error: 'Pick a room for the panel.' }, { status: 400 });
    const { stmts, id } = createPanel(snap, body);
    await runWrites(stmts);
    return Response.json({ ok: true, id });
  }
  if (!snap.panels.some((p) => p.id === body.id)) return Response.json({ error: 'No such panel' }, { status: 404 });
  if (body.op === 'update') await runWrites(updatePanel(body.id, body));
  else if (body.op === 'delete') await runWrites(deletePanel(body.id));
  else return Response.json({ error: 'Bad op' }, { status: 400 });
  return Response.json({ ok: true });
}
