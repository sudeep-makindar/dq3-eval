import { getSnapshot } from '@/lib/store';
import { getSession } from '@/lib/session';
import { panelView } from '@/lib/views';

export async function GET() {
  const s = await getSession();
  if (!s) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const view = panelView(await getSnapshot(), s.panel);
  if (!view) return Response.json({ error: 'Panel no longer exists' }, { status: 404 });
  return Response.json({ evaluator: s.name, ...view });
}
