import { NextResponse } from 'next/server';
import { saveResumeForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';
import type { ParsedResume } from '@/src/types/ats';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      storageId?: string;
      resume?: ParsedResume;
    };
    if (!body.resume) {
      return NextResponse.json({ error: 'Parsed resume payload is required.' }, { status: 400 });
    }
    const result = await saveResumeForUser({
      userId: authResult.user.id,
      resume: body.resume,
      fileName: body.fileName || body.resume.sourceFileName || 'resume.pdf',
      mimeType: body.mimeType || 'application/octet-stream',
      base64Data: body.base64Data,
      storageId: body.storageId,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to store uploaded resume.' },
      { status: 500 }
    );
  }
}
