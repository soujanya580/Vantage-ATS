import { NextResponse } from 'next/server';
import { getAdminDataExplorerOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';
import type { AdminTableName } from '@/src/types/ats';

export const dynamic = 'force-dynamic';

const VALID_TABLES: AdminTableName[] = [
  'profiles',
  'authEvents',
  'applications',
  'matchResults',
  'interviews',
  'verificationReports',
  'aiDecisions',
  'clientNotifications',
  'activityLog',
  'companies',
  'jobs',
  'candidates',
  'mail',
  'drive',
  'docs',
  'githubCache',
  'linkedinProfiles',
];

export async function GET(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  const url = new URL(req.url);
  const rawTable = (url.searchParams.get('table') || 'profiles') as AdminTableName;
  const table: AdminTableName = VALID_TABLES.includes(rawTable) ? rawTable : 'profiles';

  const payload = await getAdminDataExplorerOnServer(table);
  return NextResponse.json(payload);
}
