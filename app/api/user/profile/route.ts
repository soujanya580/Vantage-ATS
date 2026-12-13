import { NextResponse } from 'next/server';
import { saveProfileForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';
import type { CandidateProfileRecord } from '@/src/types/ats';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as { profile?: CandidateProfileRecord };
    if (!body.profile) {
      return NextResponse.json({ error: 'Profile payload is required.' }, { status: 400 });
    }
    const saved = await saveProfileForUser(authResult.user.id, body.profile);
    return NextResponse.json({ ok: true, profile: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save profile.' },
      { status: 500 }
    );
  }
}
