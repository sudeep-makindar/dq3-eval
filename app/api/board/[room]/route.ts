import { getSnapshot } from '@/lib/store';
import { boardView } from '@/lib/views';

/** Public: what an LED screen shows. Team IDs and names only. */
export async function GET(_req: Request, ctx: { params: Promise<{ room: string }> }) {
  const { room } = await ctx.params;
  return Response.json(boardView(await getSnapshot(), room.replace(/\D/g, '')), { headers: { 'Cache-Control': 'no-store' } });
}
