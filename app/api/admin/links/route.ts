import { linkStmts, parseLinksCsv } from '@/lib/admin';
import { getSnapshot, runWrites } from '@/lib/store';
import { isAdmin } from '@/lib/session';

/** { csv, replace } — first column Team ID, other columns are link names (GitHub, Final PPT …). */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { csv, replace } = await req.json().catch(() => ({}));
  if (!csv?.trim()) return Response.json({ error: 'Paste or upload the CSV first.' }, { status: 400 });
  const snap = await getSnapshot();
  try {
    const { links, unknown } = parseLinksCsv(String(csv), new Set(snap.teams.map((t) => t.id)));
    await runWrites(linkStmts(links, !!replace));
    return Response.json({ ok: true, imported: links.length, teams: new Set(links.map((l) => l.teamId)).size, unknown });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
