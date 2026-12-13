import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import {
  extractFriendlyError,
  generateWithRetryAndFallback,
  getGeminiClient,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  const ai = getGeminiClient();
  if (!ai) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as { text?: string; sourceType?: 'resume' | 'linkedin' };
    const text = (body.text || '').trim();
    if (text.length < 15) {
      return NextResponse.json(
        { error: 'Document text is too short to parse.' },
        { status: 400 }
      );
    }

    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: `Extract structured ${body.sourceType === 'linkedin' ? 'LinkedIn profile PDF' : 'resume'} facts strictly from the text below. Do NOT invent fields or hallucinate links. Preserve exact URLs from [Embedded Links: ...] if present.\n\nDOCUMENT TEXT:\n${text.slice(0, 28000)}`,
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, nullable: true },
            email: { type: Type.STRING, nullable: true },
            phone: { type: Type.STRING, nullable: true },
            location: { type: Type.STRING, nullable: true },
            currentTitle: { type: Type.STRING, nullable: true },
            yearsOfExperience: { type: Type.NUMBER, nullable: true },
            summary: { type: Type.STRING, nullable: true },
            skills: { type: Type.ARRAY, items: { type: Type.STRING } },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            links: {
              type: Type.OBJECT,
              properties: {
                github: { type: Type.STRING, nullable: true },
                linkedin: { type: Type.STRING, nullable: true },
                portfolio: { type: Type.STRING, nullable: true },
                other: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
            experience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  company: { type: Type.STRING },
                  startDate: { type: Type.STRING, nullable: true },
                  endDate: { type: Type.STRING, nullable: true },
                  description: { type: Type.STRING, nullable: true },
                },
                required: ['title', 'company'],
              },
            },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  degree: { type: Type.STRING },
                  institution: { type: Type.STRING },
                  year: { type: Type.STRING, nullable: true },
                },
                required: ['degree', 'institution'],
              },
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING, nullable: true },
                  technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                  url: { type: Type.STRING, nullable: true },
                },
                required: ['name'],
              },
            },
            certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['skills', 'experience', 'education', 'projects'],
        },
      },
    }));

    const parsed = JSON.parse((response.text || '{}').trim());
    return NextResponse.json({ parsed });
  } catch (err) {
    const friendly = extractFriendlyError(err);
    return NextResponse.json({ error: friendly.message }, { status: friendly.status });
  }
}
