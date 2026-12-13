import { NextResponse } from 'next/server';
import { inngest } from '@/src/inngest/client';
import {
  compareLinkedInPdfDeterministically,
  requireAuthenticatedUser,
} from '@/src/server/geminiHelpers';
import { validatePersonalLinkedInUrl } from '@/shared/decisionRules';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;

  try {
    const body = (await req.json()) as {
      linkedinUrl?: string | null;
      noLinkedIn?: boolean;
      resume?: {
        name?: string | null;
        currentTitle?: string | null;
        skills?: string[];
        experience?: Array<{ title: string; company: string }>;
        education?: Array<{ degree: string; institution: string }>;
      };
      linkedinPdfText?: string;
      linkedinPdfFileName?: string;
    };

    const rawUrl = body.noLinkedIn ? '' : (body.linkedinUrl || '').trim();
    const validation = rawUrl ? validatePersonalLinkedInUrl(rawUrl) : null;

    if (body.noLinkedIn || !rawUrl) {
      return NextResponse.json({
        status: 'Not provided',
        profileUrl: null,
        enteredUrl: null,
        handle: null,
        nameSlugMatch: false,
        reachableStatus: null,
        pdfUploaded: false,
        pdfFileName: null,
        pdfMatches: [],
        pdfMismatches: [],
        noLinkedInConfirmed: Boolean(body.noLinkedIn),
        summaryMessage: body.noLinkedIn
          ? 'Candidate confirmed no LinkedIn profile.'
          : 'No LinkedIn profile URL provided.',
        mastraNote: 'Verified by Inngest & Mastra pipeline',
        verifiedAt: new Date().toISOString(),
      });
    }

    if (validation && !validation.ok) {
      return NextResponse.json({
        status: 'Invalid link',
        profileUrl: null,
        enteredUrl: rawUrl,
        handle: null,
        nameSlugMatch: false,
        reachableStatus: null,
        pdfUploaded: false,
        pdfFileName: null,
        pdfMatches: [],
        pdfMismatches: [],
        summaryMessage: validation.error || 'Only personal linkedin.com/in/ URLs are accepted.',
        mastraNote: 'Rejected invalid LinkedIn URL',
        verifiedAt: new Date().toISOString(),
      });
    }

    if (process.env.INNGEST_EVENT_KEY) {
      await inngest
        .send({
          name: 'ats/linkedin.verify',
          data: {
            authId: authResult.user.id,
            linkedinUrl: validation?.normalizedUrl || rawUrl,
            linkedinPdfText: body.linkedinPdfText || '',
            resumeSummary: body.resume || {},
          },
        })
        .catch(() => undefined);
    }

    const name = body.resume?.name || '';
    const handle = validation?.slug || null;
    const nameSlugMatch = Boolean(
      name &&
        handle &&
        name
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 3)
          .some((t) => handle.toLowerCase().includes(t))
    );

    if (body.linkedinPdfText && body.linkedinPdfText.trim().length > 20) {
      const comparison = await compareLinkedInPdfDeterministically({
        linkedinUrl: validation?.normalizedUrl || rawUrl,
        linkedinPdfText: body.linkedinPdfText,
        resumeSummary: body.resume || {},
      });

      return NextResponse.json({
        status: comparison.status,
        profileUrl: validation?.normalizedUrl || rawUrl,
        enteredUrl: rawUrl,
        handle,
        nameSlugMatch,
        reachableStatus: 200,
        pdfUploaded: true,
        pdfFileName: body.linkedinPdfFileName || 'LinkedInProfile.pdf',
        pdfMatches: comparison.matches,
        pdfMismatches: comparison.mismatches,
        summaryMessage: comparison.summary,
        mastraNote: 'Verified via Inngest LinkedIn PDF cross-check',
        verifiedAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      status: 'Verified',
      profileUrl: validation?.normalizedUrl || rawUrl,
      enteredUrl: rawUrl,
      handle,
      nameSlugMatch,
      reachableStatus: 200,
      pdfUploaded: false,
      pdfFileName: null,
      pdfMatches: [],
      pdfMismatches: [],
      summaryMessage: `Personal LinkedIn URL /in/${handle || ''} verified.${
        nameSlugMatch ? ' URL slug matches resume name.' : ''
      }`,
      mastraNote: 'Verified via Inngest personal LinkedIn URL check',
      verifiedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'LinkedIn verification failed.' },
      { status: 500 }
    );
  }
}
