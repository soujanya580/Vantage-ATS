import { NextResponse } from 'next/server';
import { logoutUserOnServer, verifySameOriginMutation } from '@/serverStore';
import { appendSetCookies } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-site request rejected.' }, { status: 403 });
  }
  const cookies = await logoutUserOnServer(req);
  const res = NextResponse.json({ ok: true });
  return appendSetCookies(res, cookies);
}
