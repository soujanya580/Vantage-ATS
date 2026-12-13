import { NextResponse } from 'next/server';
import { generateResumeUploadUrlForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  const result = await generateResumeUploadUrlForUser();
  return NextResponse.json(result);
}
