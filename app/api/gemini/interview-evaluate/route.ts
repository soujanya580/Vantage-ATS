import { NextResponse } from 'next/server';
import {
  generateWithRetryAndFallback,
  getGeminiClient,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';
import {
  buildDeterministicInterviewReport,
  evaluateInterviewWithGemini,
  type EvaluateInterviewInput,
} from '@/src/server/interviewEvaluation';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  let input: EvaluateInterviewInput;
  try {
    input = (await req.json()) as EvaluateInterviewInput;
  } catch {
    return NextResponse.json({ error: 'Invalid interview evaluation payload.' }, { status: 400 });
  }

  const ai = getGeminiClient();

  try {
    const report = await evaluateInterviewWithGemini({
      ai,
      generateWithRetryAndFallback,
      input,
    });
    return NextResponse.json({ report });
  } catch {
    const report = buildDeterministicInterviewReport(input);
    return NextResponse.json({ report });
  }
}
