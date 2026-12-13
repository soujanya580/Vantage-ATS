import { NextResponse } from 'next/server';
import { patchInterviewForUser } from '@/serverStore';
import {
  generateAiDecisionReason,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';
import type { InterviewRecord } from '@/src/types/ats';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { patch?: Partial<InterviewRecord> };
    if (!body.patch) {
      return NextResponse.json({ error: 'Patch payload is required.' }, { status: 400 });
    }
    const result = await patchInterviewForUser(
      authResult.user.id,
      id,
      body.patch,
      generateAiDecisionReason
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update interview.' },
      { status: 500 }
    );
  }
}
