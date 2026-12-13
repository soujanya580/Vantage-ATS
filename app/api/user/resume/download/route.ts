import { NextResponse } from 'next/server';
import { getResumeFileForUser } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  const fileInfo = await getResumeFileForUser(authResult.user.id);
  if (!fileInfo) {
    return NextResponse.json({ error: 'No stored resume found for this account.' }, { status: 404 });
  }

  const safeName = (fileInfo.originalName || 'Resume.pdf').replace(/["\r\n]/g, '');

  if (fileInfo.kind === 'convex_url') {
    const upstream = await fetch(fileInfo.url);
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Failed to retrieve file from Convex storage.' }, { status: 502 });
    }
    const arrayBuffer = await upstream.arrayBuffer();
    return new NextResponse(arrayBuffer, {
      headers: {
        'Content-Type': fileInfo.mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeName}"`,
      },
    });
  }

  return new NextResponse(Buffer.from(fileInfo.buffer), {
    headers: {
      'Content-Type': fileInfo.mimeType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
    },
  });
}
