import { NextResponse } from 'next/server';
import { updateUserPreferencesOnServer } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export async function PATCH(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as {
      preferredName?: string;
      namePronunciation?: string;
      preferredVoiceUri?: string;
    };
    const updatedUser = await updateUserPreferencesOnServer(authResult.user.id, body);
    return NextResponse.json({ ok: true, user: updatedUser });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to save preferences.' },
      { status: 500 }
    );
  }
}
