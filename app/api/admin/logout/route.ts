import { clearAdmin } from '@/lib/session';

export async function POST() {
  await clearAdmin();
  return Response.json({ ok: true });
}
