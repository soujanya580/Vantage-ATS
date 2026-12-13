import { NextResponse } from 'next/server';
import { getInterviewByIdOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const { id } = await context.params;
  const result = await getInterviewByIdOnServer(id);
  if (!result.interview) {
    return NextResponse.json({ error: 'Interview not found.' }, { status: 404 });
  }
  return NextResponse.json(result);
}
