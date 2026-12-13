import { NextResponse } from 'next/server';
import { addApplicationForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';
import type { ApplicationRecord } from '@/src/types/ats';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as { application?: ApplicationRecord };
    if (!body.application) {
      return NextResponse.json({ error: 'Application payload is required.' }, { status: 400 });
    }
    const applications = await addApplicationForUser(authResult.user.id, body.application);
    return NextResponse.json({ applications });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save application.' },
      { status: 500 }
    );
  }
}
