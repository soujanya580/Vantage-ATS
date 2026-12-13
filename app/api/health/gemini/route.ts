import { NextResponse } from 'next/server';
import { getGeminiClient } from '@/src/server/geminiHelpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ configured: Boolean(getGeminiClient()) });
}
