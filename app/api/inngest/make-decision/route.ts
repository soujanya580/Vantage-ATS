import { NextResponse } from 'next/server';
import { inngest } from '@/src/inngest/client';
import {
  getWorkspaceForUser,
  runAiDecisionForInterview,
} from '@/serverStore';
import {
  generateAiDecisionReason,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  try {
    const body = (await req.json()) as { interviewId?: string };
    if (!body.interviewId) {
      return NextResponse.json({ error: 'interviewId is required.' }, { status: 400 });
    }

    const workspace = await getWorkspaceForUser(authResult.user);
    const interview = workspace.interviews.find((i) => i.id === body.interviewId);
    if (!interview) {
      return NextResponse.json({ error: 'Interview not found.' }, { status: 404 });
    }

    if (process.env.INNGEST_EVENT_KEY) {
      await inngest
        .send({
          name: 'ats/decision.evaluate',
          data: {
            userId: authResult.user.id,
            interview,
            trigger: 'manual_reeval',
          },
        })
        .catch(() => undefined);
    }

    const decision = await runAiDecisionForInterview({
      userId: authResult.user.id,
      interview,
      trigger: 'manual_reeval',
      aiReasonGenerator: generateAiDecisionReason,
    });

    return NextResponse.json({ ok: true, decision });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to evaluate AI decision.' },
      { status: 500 }
    );
  }
}
