import { NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import { auth, ensureAuthReady } from '@/src/server/auth';

const handler = toNextJsHandler(auth);

function isBlockedEmailEndpoint(req: Request): boolean {
  try {
    const pathname = new URL(req.url).pathname;
    return (
      pathname === '/api/auth/sign-up/email' ||
      pathname === '/api/auth/sign-in/email'
    );
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  if (isBlockedEmailEndpoint(req)) {
    return NextResponse.json(
      { error: 'Please use /api/auth/register or /api/auth/login.' },
      { status: 404 }
    );
  }
  await ensureAuthReady();
  return handler.GET(req);
}

export async function POST(req: Request) {
  if (isBlockedEmailEndpoint(req)) {
    return NextResponse.json(
      { error: 'Please use /api/auth/register or /api/auth/login.' },
      { status: 404 }
    );
  }
  await ensureAuthReady();
  return handler.POST(req);
}
