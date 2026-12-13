import { NextResponse } from 'next/server';
import { getPublicStatsOnServer } from '@/serverStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const result = await getPublicStatsOnServer();
  return NextResponse.json(result);
}
