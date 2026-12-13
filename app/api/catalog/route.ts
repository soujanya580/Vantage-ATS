import { NextResponse } from 'next/server';
import { getCatalogOnServer } from '@/serverStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const catalog = await getCatalogOnServer();
  return NextResponse.json(catalog);
}
