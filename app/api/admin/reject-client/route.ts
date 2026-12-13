import { NextResponse } from 'next/server';
import { rejectClientOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const body = (await req.json()) as { clientId?: string; reason?: string };
  if (!body.clientId) {
    return NextResponse.json({ error: 'clientId is required.' }, { status: 400 });
  }
  const result = await rejectClientOnServer(
    body.clientId,
    body.reason || 'Rejected by administrator',
    authResult.user
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, users: result.users });
}
