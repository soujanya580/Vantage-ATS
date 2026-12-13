import { NextResponse } from 'next/server';
import { addCustomRoleOnServer, getCatalogOnServer } from '@/serverStore';
import { requireAdminUser } from '@/src/server/geminiHelpers';
import type { JobDescription } from '@/src/types/ats';

export async function POST(req: Request) {
  const authResult = await requireAdminUser(req);
  if ('response' in authResult) return authResult.response;

  try {
    const body = (await req.json()) as {
      companyId: string;
      title: string;
      department: string;
      location: string;
      workMode: JobDescription['workMode'];
      employmentType: JobDescription['employmentType'];
      experienceRange: string;
      minYears: number;
      minMatchScore: number;
      requiredSkills: string[];
      preferredSkills: string[];
      responsibilities: string[];
      qualifications: string[];
      summary: string;
    };

    const result = await addCustomRoleOnServer(body, authResult.user);
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }
    const catalog = await getCatalogOnServer();
    return NextResponse.json({ ok: true, role: result.role, catalog });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to create role.' },
      { status: 500 }
    );
  }
}
