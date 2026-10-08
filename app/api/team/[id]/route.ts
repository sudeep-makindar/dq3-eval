import { getSnapshot } from '@/lib/store';
import { getSession } from '@/lib/session';
import { teamView } from '@/lib/views';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { id } = await ctx.params;
  const view = teamView(await getSnapshot(), decodeURIComponent(id));
  if (!view) return Response.json({ error: 'No such team' }, { status: 404 });
  return Response.json(view);
}
