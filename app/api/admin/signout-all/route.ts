import { NextResponse } from 'next/server';
import { signOutAllSessionsOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const result = await signOutAllSessionsOnServer(authResult.user);
  return NextResponse.json({ ok: true, revokedAtIst: result.revokedAtIst });
}
