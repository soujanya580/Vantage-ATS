import { NextResponse } from 'next/server';
import { loginUserOnServer, verifySameOriginMutation } from '@/serverStore';
import { appendSetCookies } from '@/src/server/geminiHelpers';
import type { UserRole } from '@/src/types/ats';

export async function POST(req: Request) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-site request rejected.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      expectedRole?: UserRole;
    };

    const result = await loginUserOnServer(
      {
        email: body.email || '',
        password: body.password || '',
        expectedRole: body.expectedRole,
      },
      req
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.lockedOut ? 429 : 401 }
      );
    }

    const res = NextResponse.json({
      ok: true,
      user: result.user,
      sessionToken: result.sessionToken,
    });
    if (result.sessionToken) {
      res.headers.set('set-auth-token', result.sessionToken);
    }
    return appendSetCookies(res, result.setCookies);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Login failed.' },
      { status: 500 }
    );
  }
}
