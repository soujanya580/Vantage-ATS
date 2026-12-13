import { NextResponse } from 'next/server';
import { adminExistsOnServer } from '@/serverStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const exists = await adminExistsOnServer();
    return NextResponse.json({ exists });
  } catch {
    return NextResponse.json({ exists: false });
  }
}
