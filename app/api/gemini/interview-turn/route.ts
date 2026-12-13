import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import {
  generateWithRetryAndFallback,
  getGeminiClient,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';
import { enforceOneSentenceQuestion, sanitizeAiTextWithSpeakName } from '@/shared/speakableName';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  const ai = getGeminiClient();
  const body = (await req.json()) as {
    companyName?: string;
    roleTitle?: string;
    mode?: string;
    currentQuestion?: string;
    nextQuestion?: string | null;
    candidateAnswer?: string;
    followUpCount?: number;
    candidateSkills?: string[];
    displayName?: string | null;
    speakName?: string;
  };

  const speakName = (body.speakName || 'there').trim();
  if (!ai) {
    const fallbackNext = body.nextQuestion
      ? enforceOneSentenceQuestion(
          sanitizeAiTextWithSpeakName(body.nextQuestion, body.displayName, speakName)
        )
      : null;
    return NextResponse.json({
      action: 'next',
      difficultyAdjustment: 'same',
      aiReply: fallbackNext
        ? `Thank you for explaining that — ${fallbackNext}`
        : `Thank you ${speakName !== 'there' ? speakName : 'for your time'} for completing the interview today.`,
    });
  }

  try {
    const allowFollowUp = (body.followUpCount ?? 0) === 0;
    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: `You are conducting a live ${body.mode || 'Technical'} interview for ${body.roleTitle} at ${body.companyName}.
Candidate speakable first name: ${speakName}.
Current Question: ${body.currentQuestion || ''}
Candidate Answer: ${body.candidateAnswer || ''}
Follow-ups already asked on this question: ${body.followUpCount ?? 0}.
Planned Next Question: ${body.nextQuestion || 'NONE (closing turn)'}

RULES:
- If the answer is vague and allowFollowUp=${allowFollowUp}, choose action="follow_up" and ask ONE concise follow-up sentence ending with "?".
- Otherwise choose action="next". If Planned Next Question exists, briefly acknowledge their answer and smoothly ask the next question in ONE clean sentence ending with "?". If Planned Next Question is NONE, thank ${speakName !== 'there' ? speakName : 'the candidate'} warmly in one closing sentence.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            action: { type: Type.STRING },
            difficultyAdjustment: { type: Type.STRING },
            aiReply: { type: Type.STRING },
          },
          required: ['action', 'difficultyAdjustment', 'aiReply'],
        },
      },
    }));

    const parsed = JSON.parse((response.text || '{}').trim()) as {
      action?: string;
      difficultyAdjustment?: string;
      aiReply?: string;
    };

    const action = parsed.action === 'follow_up' && allowFollowUp ? 'follow_up' : 'next';
    const sanitized = sanitizeAiTextWithSpeakName(
      parsed.aiReply || body.nextQuestion || 'Thank you for completing the interview.',
      body.displayName,
      speakName
    );

    return NextResponse.json({
      action,
      difficultyAdjustment: parsed.difficultyAdjustment || 'same',
      aiReply:
        action === 'follow_up' || body.nextQuestion
          ? enforceOneSentenceQuestion(sanitized) || sanitized
          : sanitized,
    });
  } catch {
    const fallbackNext = body.nextQuestion
      ? enforceOneSentenceQuestion(
          sanitizeAiTextWithSpeakName(body.nextQuestion, body.displayName, speakName)
        )
      : null;
    return NextResponse.json({
      action: 'next',
      difficultyAdjustment: 'same',
      aiReply: fallbackNext
        ? `Got it, thanks — ${fallbackNext}`
        : `Thank you ${speakName !== 'there' ? speakName : 'for your time'} for completing the interview.`,
    });
  }
}
