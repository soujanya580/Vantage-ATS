import { NextResponse } from 'next/server';
import { markUserImportOnServer } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as {
      kind?: 'email' | 'drive' | 'doc';
      itemId?: string;
    };
    if (!body.kind || !body.itemId) {
      return NextResponse.json({ error: 'kind and itemId are required.' }, { status: 400 });
    }
    const data = await markUserImportOnServer(authResult.user, body.kind, body.itemId);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to mark import.' },
      { status: 500 }
    );
  }
}
