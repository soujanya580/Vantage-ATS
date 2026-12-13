import { NextResponse } from 'next/server';
import { getClientNotificationsOnServer } from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;
  if (user.role !== 'client' || user.approvalStatus !== 'approved') {
    return NextResponse.json({ notifications: [] });
  }
  const notifications = await getClientNotificationsOnServer(user.companyName || user.companyId);
  return NextResponse.json({ notifications });
}
