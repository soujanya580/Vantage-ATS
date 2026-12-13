import { NextResponse } from 'next/server';
import { getAdminDashboardAnalyticsOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const url = new URL(req.url);
  const rawRange = url.searchParams.get('range') || '30d';
  const range: '7d' | '30d' | '90d' | 'all' =
    rawRange === '7d' || rawRange === '90d' || rawRange === 'all' ? rawRange : '30d';

  const payload = await getAdminDashboardAnalyticsOnServer(range);
  return NextResponse.json(payload);
}
