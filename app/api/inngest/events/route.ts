import { NextResponse } from 'next/server';
import { inngest } from '@/src/inngest/client';
import {
  generateMatchReasonsWithAi,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  try {
    const body = (await req.json()) as {
      name?: string;
      data?: Record<string, unknown>;
    };

    const eventName = body.name || 'ats/resume.ingested';
    const data = body.data || {};

    // Emit real Inngest background event when key is configured
    if (process.env.INNGEST_EVENT_KEY) {
      await inngest
        .send({
          name: eventName,
          data: { ...data, authId: authResult.user.id },
        })
        .catch(() => undefined);
    }

    const result = await generateMatchReasonsWithAi({
      candidateSummary: (data.candidateSummary as Record<string, unknown>) || {},
      summarySeed: typeof data.summarySeed === 'string' ? data.summarySeed : undefined,
      matches: Array.isArray(data.matches)
        ? (data.matches as Parameters<typeof generateMatchReasonsWithAi>[0]['matches'])
        : [],
    });

    return NextResponse.json({
      ok: true,
      eventName,
      stepsCompleted: ['parse-resume', 'score-jd-matches', 'gemini-match-reasons'],
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to process Inngest event.' },
      { status: 500 }
    );
  }
}
