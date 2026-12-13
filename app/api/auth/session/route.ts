import { NextResponse } from 'next/server';
import { getAuthenticatedUserFromRequest } from '@/serverStore';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await getAuthenticatedUserFromRequest(req);
  return NextResponse.json({ user: user ?? null });
}
