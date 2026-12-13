import { NextResponse } from 'next/server';
import { registerUserOnServer, verifySameOriginMutation } from '@/serverStore';
import type { UserRole } from '@/src/types/ats';

export async function POST(req: Request) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-site request rejected.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      companyName?: string;
      companyId?: string;
    };

    const role: UserRole =
      body.role === 'admin' || body.role === 'client' ? body.role : 'user';

    const result = await registerUserOnServer(
      {
        name: body.name || '',
        email: body.email || '',
        password: body.password || '',
        role,
        companyName: body.companyName,
        companyId: body.companyId,
      },
      req
    );

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }

    const welcomeEmail = {
      from: 'onboarding@vantage-ats.tsit.io',
      to: result.user.email,
      subject:
        result.user.role === 'client'
          ? `Vantage ATS Partner Registration Pending — ${result.user.companyName || 'Company'}`
          : result.user.role === 'admin'
          ? 'Vantage ATS Admin Workspace Provisioned'
          : 'Welcome to Vantage ATS — Account Ready',
      body:
        result.user.role === 'client'
          ? `Hello ${result.user.name},\n\nYour Client Partner account for ${result.user.companyName || 'your organization'} has been registered and is awaiting workspace admin approval.\n\nBest,\nVantage ATS`
          : `Hello ${result.user.name},\n\nYour ${result.user.role} workspace on Vantage ATS is now active.\n\nBest,\nVantage ATS`,
      sentAt: new Date().toISOString(),
    };

    return NextResponse.json({ ok: true, user: result.user, welcomeEmail });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Registration failed.' },
      { status: 500 }
    );
  }
}
