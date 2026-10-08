import { passwordMatches, setAdmin } from '@/lib/session';

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({}));
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return Response.json({ error: 'ADMIN_PASSWORD is not configured on the server.' }, { status: 500 });
  if (!password || !passwordMatches(String(password), expected)) return Response.json({ error: 'Wrong admin password.' }, { status: 401 });
  await setAdmin();
  return Response.json({ ok: true });
}
