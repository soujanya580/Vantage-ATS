import { GoogleGenAI, Type } from '@google/genai';
import { NextResponse } from 'next/server';
import {
  getAuthenticatedUserFromRequest,
  recordAccessDeniedEvent,
  verifySameOriginMutation,
} from '@/serverStore';
import { mastra } from '@/src/mastra';
import type { AuthUser } from '@/src/types/ats';
import { validatePersonalLinkedInUrl } from '@/shared/decisionRules';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractFriendlyError(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown server error');
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(raw)) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(raw)) {
    return {
      status: 500,
      message: 'Gemini API key is missing or invalid in server environment variables.',
    };
  }
  return { status: 500, message: raw };
}

export async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  buildRequest: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  try {
    return await ai.models.generateContent(buildRequest(GEMINI_PRIMARY_MODEL));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      /429|RESOURCE_EXHAUSTED|NOT_FOUND|404|model|500|502|503|504|UNAVAILABLE|DEADLINE|timeout|network|fetch/i.test(
        msg
      )
    ) {
      return await ai.models.generateContent(buildRequest(GEMINI_FALLBACK_MODEL));
    }
    throw err;
  }
}

export function getRequestMeta(req: Request): { ip?: string; userAgent?: string } {
  const forwarded = req.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0]?.trim() : undefined;
  const userAgent = req.headers.get('user-agent') || undefined;
  return { ip, userAgent };
}

export function appendSetCookies(res: NextResponse, cookies: string[]): NextResponse {
  for (const c of cookies) {
    res.headers.append('Set-Cookie', c);
  }
  return res;
}

export async function requireAuthenticatedUser(
  req: Request
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !verifySameOriginMutation(req)) {
    return {
      response: NextResponse.json(
        { error: 'Cross-site state-changing request rejected.' },
        { status: 403 }
      ),
    };
  }
  const user = await getAuthenticatedUserFromRequest(req);
  if (!user) {
    return {
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }
  return { user };
}

export async function requireAdminUser(
  req: Request
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult;
  if (authResult.user.role !== 'admin') {
    const urlPath = (() => {
      try {
        return new URL(req.url).pathname;
      } catch {
        return '/api/admin';
      }
    })();
    await recordAccessDeniedEvent(authResult.user, urlPath, getRequestMeta(req));
    return {
      response: NextResponse.json(
        { error: 'Forbidden: Admin access required.' },
        { status: 403 }
      ),
    };
  }
  return { user: authResult.user };
}

export async function generateAiDecisionReason(context: {
  candidateName: string;
  companyName: string;
  roleTitle: string;
  matchScore: number;
  threshold: number;
  interviewScore: number | null;
  interviewStatus: string;
  linkedinStatus: string;
  githubStatus: string;
  decision: 'Shortlisted' | 'Next round' | 'Rejected';
  nextRound?: string;
  matchedRule: string;
}): Promise<string | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  try {
    // Attempt Mastra AI agent when available alongside @google/genai fallback
    const mastraAgent = mastra.getAgent('decisionAgent');
    if (mastraAgent && process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      const result = await mastraAgent.generate(
        `Write 1-2 crisp factual sentences explaining this hiring decision. Never invent details.
Candidate: ${context.candidateName}, Role: ${context.roleTitle} at ${context.companyName}
JD Match: ${context.matchScore}% (threshold ${context.threshold}%), Interview: ${context.interviewStatus} (score ${context.interviewScore ?? 'N/A'}/100)
LinkedIn: ${context.linkedinStatus}, GitHub: ${context.githubStatus}
Decision: ${context.decision}${context.nextRound ? ` -> ${context.nextRound}` : ''}`
      );
      if (result?.text && result.text.trim().length > 15) {
        return result.text.trim();
      }
    }
  } catch {
    // Fallback to GoogleGenAI SDK using GEMINI_API_KEY below
  }

  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: `Write 1-2 crisp, factual sentences explaining this deterministic ATS hiring decision. Only state facts present in the payload.
Candidate: ${context.candidateName}
Company & Role: ${context.companyName} — ${context.roleTitle}
JD Match Score: ${context.matchScore}% (Threshold: ${context.threshold}%)
Interview Status: ${context.interviewStatus} (Score: ${context.interviewScore ?? 'N/A'}/100)
LinkedIn Status: ${context.linkedinStatus}
GitHub Status: ${context.githubStatus}
Decision: ${context.decision}${context.nextRound ? ` (Next Round: ${context.nextRound})` : ''}
Matched Rule: ${context.matchedRule}`,
    }));
    const text = (response.text || '').trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function generateMatchReasonsWithAi(params: {
  candidateSummary: Record<string, unknown>;
  summarySeed?: string;
  matches: Array<{
    companyId: string;
    companyName: string;
    roleId: string;
    roleTitle: string;
    score: number;
    matchedSkills: string[];
    missingSkills: string[];
    minYears?: number;
  }>;
}): Promise<{ aiOverallSummary: string; reasons: Record<string, string> }> {
  const ai = getGeminiClient();
  const fallbackSummary =
    (typeof params.summarySeed === 'string' && params.summarySeed.trim()) ||
    'Candidate profile evaluated against open engineering roles.';
  const localReasons: Record<string, string> = {};
  for (const m of params.matches) {
    localReasons[`${m.companyId}::${m.roleId}`] = `${m.companyName} ${m.roleTitle}: ${
      m.matchedSkills.length > 0
        ? `Matches ${m.matchedSkills.slice(0, 4).join(', ')}`
        : 'Partial foundational overlap'
    }${
      m.missingSkills.length > 0
        ? `; missing ${m.missingSkills.slice(0, 3).join(', ')}.`
        : ' — meets core skill requirements.'
    }`;
  }

  if (!ai || params.matches.length === 0) {
    return { aiOverallSummary: fallbackSummary, reasons: localReasons };
  }

  try {
    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: `Summarize this candidate profile and write one factual 1-sentence fit reason per role key. Never invent facts not in candidateSummary.
candidateSummary: ${JSON.stringify(params.candidateSummary)}
roles: ${JSON.stringify(params.matches)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            aiOverallSummary: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['key', 'reason'],
              },
            },
          },
          required: ['aiOverallSummary', 'items'],
        },
      },
    }));
    const raw = (response.text || '{}').trim();
    const parsed = JSON.parse(raw) as {
      aiOverallSummary?: string;
      items?: Array<{ key: string; reason: string }>;
    };
    const mergedReasons = { ...localReasons };
    for (const item of parsed.items || []) {
      if (item.key && item.reason) mergedReasons[item.key] = item.reason;
    }
    return {
      aiOverallSummary: parsed.aiOverallSummary?.trim() || fallbackSummary,
      reasons: mergedReasons,
    };
  } catch {
    return { aiOverallSummary: fallbackSummary, reasons: localReasons };
  }
}

export async function compareLinkedInPdfDeterministically(params: {
  linkedinUrl: string | null;
  linkedinPdfText: string;
  resumeSummary: {
    name?: string | null;
    currentTitle?: string | null;
    skills?: string[];
    experience?: Array<{ title: string; company: string }>;
    education?: Array<{ degree: string; institution: string }>;
  };
}): Promise<{
  status: 'Profile PDF verified' | 'Mismatch found' | 'Verified' | 'Invalid link' | 'Not provided';
  normalizedUrl: string | null;
  handle: string | null;
  matches: string[];
  mismatches: string[];
  summary: string;
}> {
  const validation = params.linkedinUrl ? validatePersonalLinkedInUrl(params.linkedinUrl) : null;
  const pdfLower = (params.linkedinPdfText || '').toLowerCase();
  const matches: string[] = [];
  const mismatches: string[] = [];

  const candidateName = (params.resumeSummary.name || '').trim();
  if (candidateName) {
    const tokens = candidateName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const matchedName = tokens.length > 0 && tokens.every((t) => pdfLower.includes(t));
    if (matchedName) {
      matches.push(`Candidate name "${candidateName}" matches the LinkedIn profile PDF.`);
    } else {
      mismatches.push(`Resume name "${candidateName}" was not clearly matched inside the LinkedIn PDF.`);
    }
  }

  const companies = (params.resumeSummary.experience || [])
    .map((e) => e.company?.trim())
    .filter((c): c is string => Boolean(c && c.length >= 2))
    .slice(0, 5);
  for (const company of companies) {
    if (pdfLower.includes(company.toLowerCase())) {
      matches.push(`Employer "${company}" verified on both resume and LinkedIn PDF.`);
    } else {
      mismatches.push(`Employer "${company}" on resume was not found in LinkedIn PDF.`);
    }
  }

  const matchedSkills = (params.resumeSummary.skills || [])
    .filter((s) => s.length >= 2 && pdfLower.includes(s.toLowerCase()))
    .slice(0, 8);
  if (matchedSkills.length > 0) {
    matches.push(`Matched skills across resume and LinkedIn PDF: ${matchedSkills.join(', ')}.`);
  }

  const status: 'Profile PDF verified' | 'Mismatch found' =
    matches.length >= 1 && mismatches.length <= 1 ? 'Profile PDF verified' : 'Mismatch found';

  return {
    status,
    normalizedUrl: validation?.ok ? validation.normalizedUrl : null,
    handle: validation?.ok ? validation.slug : null,
    matches,
    mismatches,
    summary:
      status === 'Profile PDF verified'
        ? `LinkedIn profile PDF verified (${matches.length} alignment point(s) confirmed).`
        : `LinkedIn profile PDF check flagged ${mismatches.length} discrepancy item(s).`,
  };
}
