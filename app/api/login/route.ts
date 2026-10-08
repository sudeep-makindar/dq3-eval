import { getSnapshot } from '@/lib/store';
import { passwordMatches, setSession } from '@/lib/session';

export async function POST(req: Request) {
  const { name, panel, password } = await req.json().catch(() => ({}));
  if (!name?.trim() || !panel || !password) return Response.json({ error: 'Fill in your name, panel and password.' }, { status: 400 });
  const snap = await getSnapshot();
  const p = snap.panels.find((x) => x.id === panel);
  if (!p || !passwordMatches(String(password), p.password)) {
    return Response.json({ error: 'Wrong password for this panel.' }, { status: 401 });
  }
  if (!p.open) return Response.json({ error: 'This panel is closed. Ask the admin to open it.' }, { status: 403 });
  await setSession({ name: String(name).trim().slice(0, 80), panel: p.id, iat: Math.floor(Date.now() / 1000) });
  return Response.json({ ok: true });
}

/** Panel list for the login dropdown (no passwords). */
export async function GET() {
  const snap = await getSnapshot();
  return Response.json({ panels: snap.panels.filter((p) => p.open).map((p) => ({ id: p.id, name: p.name, venue: p.venue, teams: p.teams.length })) });
}
