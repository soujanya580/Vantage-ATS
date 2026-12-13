import { NextResponse } from 'next/server';
import { getAdminCandidateDetailOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ authId: string }> }
) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const { authId } = await context.params;
  const detail = await getAdminCandidateDetailOnServer(authId);
  if (!detail) {
    return NextResponse.json({ error: 'Candidate not found.' }, { status: 404 });
  }
  return NextResponse.json(detail);
}
