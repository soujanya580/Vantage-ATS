import { NextResponse } from 'next/server';
import { getProfileForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  const { id } = await context.params;
  if (id !== authResult.user.id && authResult.user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const data = await getProfileForUser(id);
  return NextResponse.json({ userId: id, ...data });
}
