import { NextResponse } from 'next/server';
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
    const body = (await req.json()) as { base64Data?: string; mimeType?: string };
    if (!body.base64Data) {
      return NextResponse.json({ error: 'base64Data is required.' }, { status: 400 });
    }

    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: body.mimeType || 'application/pdf',
                data: body.base64Data!,
              },
            },
            {
              text: 'Transcribe all readable text, contact details, links, experience, education, projects, and skills from this document accurately without inventing anything.',
            },
          ],
        },
      ],
      config: { temperature: 0 },
    }));

    return NextResponse.json({ text: (response.text || '').trim() });
  } catch (err) {
    const friendly = extractFriendlyError(err);
    return NextResponse.json({ error: friendly.message }, { status: friendly.status });
  }
}
