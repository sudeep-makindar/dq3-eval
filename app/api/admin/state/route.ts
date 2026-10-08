import { getSnapshot } from '@/lib/store';
import { isAdmin } from '@/lib/session';
import { adminView } from '@/lib/views';

export async function GET() {
  if (!(await isAdmin())) return Response.json({ error: 'Not logged in' }, { status: 401 });
  return Response.json(adminView(await getSnapshot()));
}
