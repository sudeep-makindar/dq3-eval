import { bulkPanels, createPanel, deletePanel, roomNote, updatePanel } from '@/lib/admin';
import { getSnapshot, runWrites } from '@/lib/store';
import { isAdmin } from '@/lib/session';

/**
 * { op: 'create', name?, room } | { op: 'update', id, name?, room?, open?, password?, paused?, hidden?, note? } | { op: 'delete', id }
 * { op: 'bulk', paused?, hidden?, room? }  every panel (or one room's)  ·  { op: 'roomNote', room, note }
 */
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
  if (body.op === 'bulk') {
    await runWrites(bulkPanels(body, typeof body.room === 'string' && body.room ? body.room : undefined));
    return Response.json({ ok: true });
  }
  if (body.op === 'roomNote') {
    if (typeof body.room !== 'string' || !body.room.trim()) return Response.json({ error: 'Which room?' }, { status: 400 });
    await runWrites(roomNote(body.room, String(body.note ?? '')));
    return Response.json({ ok: true });
  }
  if (!snap.panels.some((p) => p.id === body.id)) return Response.json({ error: 'No such panel' }, { status: 404 });
  if (body.op === 'update') await runWrites(updatePanel(body.id, body));
  else if (body.op === 'delete') await runWrites(deletePanel(body.id));
  else return Response.json({ error: 'Bad op' }, { status: 400 });
  return Response.json({ ok: true });
}
