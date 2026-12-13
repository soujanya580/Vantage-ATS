import { NextResponse } from 'next/server';
import {
  generateMatchReasonsWithAi,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  try {
    const body = (await req.json()) as {
      candidateSummary?: Record<string, unknown>;
      summarySeed?: string;
      matches?: Array<{
        companyId: string;
        companyName: string;
        roleId: string;
        roleTitle: string;
        score: number;
        matchedSkills: string[];
        missingSkills: string[];
        minYears?: number;
      }>;
    };
    const result = await generateMatchReasonsWithAi({
      candidateSummary: body.candidateSummary || {},
      summarySeed: body.summarySeed,
      matches: Array.isArray(body.matches) ? body.matches : [],
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate match reasons.' },
      { status: 500 }
    );
  }
}
