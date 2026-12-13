import { NextResponse } from 'next/server';
import { approveClientOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const body = (await req.json()) as { clientId?: string; note?: string };
  if (!body.clientId) {
    return NextResponse.json({ error: 'clientId is required.' }, { status: 400 });
  }
  const users = await approveClientOnServer(body.clientId, authResult.user, body.note);
  return NextResponse.json({ ok: true, users });
}
