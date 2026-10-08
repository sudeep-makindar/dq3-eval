import { appendEvent, getSnapshot } from '@/lib/store';
import { getSession } from '@/lib/session';

/** Mark a team absent (moves to the back of this panel's queue) or bring it back. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { teamId, action } = await req.json().catch(() => ({}));
  const panel = (await getSnapshot()).panels.find((p) => p.id === s.panel);
  if (!panel?.teams.includes(teamId)) return Response.json({ error: 'That team is not in your panel.' }, { status: 400 });
  if (action !== 'ABSENT' && action !== 'RETURN') return Response.json({ error: 'Bad action' }, { status: 400 });
  await appendEvent({ ts: new Date().toISOString(), panel: s.panel, teamId, action, by: s.name });
  return Response.json({ ok: true });
}
