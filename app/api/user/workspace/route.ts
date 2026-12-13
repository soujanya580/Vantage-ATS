import { NextResponse } from 'next/server';
import { getWorkspaceForUser, runMissedInterviewsSweep } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  await runMissedInterviewsSweep().catch(() => 0);
  const data = await getWorkspaceForUser(authResult.user);
  return NextResponse.json(data);
}
