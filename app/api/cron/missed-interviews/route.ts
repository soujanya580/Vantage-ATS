import { NextResponse } from 'next/server';
import { runMissedInterviewsSweep } from '@/serverStore';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const expectedSecret = (process.env.CRON_SECRET || '').trim();
  if (expectedSecret) {
    const authHeader = req.headers.get('authorization') || '';
    const cronHeader = req.headers.get('x-cron-secret') || '';
    const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (bearerToken !== expectedSecret && cronHeader !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
    }
  }
  const updatedCount = await runMissedInterviewsSweep();
  return NextResponse.json({ ok: true, updatedCount });
}
