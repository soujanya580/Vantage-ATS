import { NextResponse } from 'next/server';
import { getClientInterviewByIdOnServer } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;
  if (user.role !== 'client' || user.approvalStatus !== 'approved') {
    return NextResponse.json({ error: 'Approved Client access required.' }, { status: 403 });
  }
  const { id } = await context.params;
  const result = await getClientInterviewByIdOnServer(user.companyName || user.companyId, id);
  if (!result.interview) {
    return NextResponse.json({ error: 'Interview not found for your company.' }, { status: 404 });
  }
  return NextResponse.json(result);
}
