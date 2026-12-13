import { NextResponse } from 'next/server';
import { getConvexHealthStatus } from '@/serverConvexSync';

export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await getConvexHealthStatus();
  return NextResponse.json(status);
}
