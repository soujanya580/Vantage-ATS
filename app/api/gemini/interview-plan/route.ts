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
  if (!ai) {
    return NextResponse.json({ questions: [] });
  }

  try {
    const body = (await req.json()) as {
      companyName?: string;
      companyIndustry?: string;
      roleTitle?: string;
      requiredSkills?: string[];
      jdSummary?: string;
      mode?: string;
      displayName?: string | null;
      speakName?: string;
      candidateResume?: Record<string, unknown>;
    };

    const speakName = (body.speakName || 'there').trim();
    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: `Generate an 8-question ${body.mode || 'Technical'} interview plan for "${body.roleTitle}" at ${body.companyName} (${body.companyIndustry || 'Technology'}).
Candidate speakable first name: ${speakName}.
STRICT RULES:
1. Every question MUST be ONE natural spoken sentence ending with a question mark.
2. Address the candidate ONLY by "${speakName}" if using a name (never full names or initials).
3. Include 2 Project-Based questions referencing real resume projects/experience, 2 Technical questions on required JD skills, 2 Scenario questions, and 2 Behavioral questions.
4. Set "source" to either "From your resume: <project/role>" or "From the role: <skill/responsibility>".

JD Summary: ${body.jdSummary || ''}
Required Skills: ${(body.requiredSkills || []).join(', ')}
Candidate Resume: ${JSON.stringify(body.candidateResume || {})}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING },
                  question: { type: Type.STRING },
                  focusArea: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  source: { type: Type.STRING },
                },
                required: ['id', 'category', 'question', 'focusArea', 'difficulty', 'source'],
              },
            },
          },
          required: ['questions'],
        },
      },
    }));

    const parsed = JSON.parse((response.text || '{}').trim()) as {
      questions?: Array<{
        id: string;
        category: string;
        question: string;
        focusArea: string;
        difficulty: string;
        source: string;
      }>;
    };

    const cleaned = (parsed.questions || []).slice(0, 8).map((q, idx) => ({
      id: q.id || `q${idx + 1}`,
      category: q.category || 'Technical',
      question:
        enforceOneSentenceQuestion(
          sanitizeAiTextWithSpeakName(q.question, body.displayName, speakName)
        ) || q.question,
      focusArea: q.focusArea || 'Engineering',
      difficulty: q.difficulty || 'Medium',
      source: q.source || 'From the role: Core competencies',
    }));

    return NextResponse.json({ questions: cleaned });
  } catch {
    return NextResponse.json({ questions: [] });
  }
}
