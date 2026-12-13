import { NextResponse } from 'next/server';
import { getUserMyDataOnServer } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  const data = await getUserMyDataOnServer(authResult.user.id);
  return NextResponse.json(data);
}
