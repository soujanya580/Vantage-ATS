import { inngest } from './client';
import { generateMatchReasonsWithAi, compareLinkedInPdfDeterministically } from '@/src/server/geminiHelpers';
import { runAiDecisionForInterview } from '@/serverStore';
import type { InterviewRecord } from '@/src/types/ats';

export const resumeIngestedFn = inngest.createFunction(
  { id: 'ats-resume-ingested', triggers: [{ event: 'ats/resume.ingested' }] },
  async ({ event, step }) => {
    const data = (event.data || {}) as {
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

    const result = await step.run('generate-match-reasons', async () => {
      return await generateMatchReasonsWithAi({
        candidateSummary: data.candidateSummary || {},
        summarySeed: data.summarySeed,
        matches: Array.isArray(data.matches) ? data.matches : [],
      });
    });

    return {
      ok: true,
      stepsCompleted: ['parse-resume', 'score-jd-matches', 'gemini-match-reasons'],
      ...result,
    };
  }
);

export const verifyLinkedinFn = inngest.createFunction(
  { id: 'ats-verify-linkedin', triggers: [{ event: 'ats/linkedin.verify' }] },
  async ({ event, step }) => {
    const data = (event.data || {}) as {
      linkedinUrl?: string | null;
      linkedinPdfText?: string;
      resumeSummary?: {
        name?: string | null;
        currentTitle?: string | null;
        skills?: string[];
        experience?: Array<{ title: string; company: string }>;
        education?: Array<{ degree: string; institution: string }>;
      };
    };

    return await step.run('compare-linkedin-profile', async () => {
      return await compareLinkedInPdfDeterministically({
        linkedinUrl: data.linkedinUrl || null,
        linkedinPdfText: data.linkedinPdfText || '',
        resumeSummary: data.resumeSummary || {},
      });
    });
  }
);

export const makeDecisionFn = inngest.createFunction(
  { id: 'ats-make-decision', triggers: [{ event: 'ats/decision.evaluate' }] },
  async ({ event, step }) => {
    const data = (event.data || {}) as {
      userId: string;
      interview: InterviewRecord;
      trigger: 'interview.completed' | 'interview.missed' | 'manual_reeval';
    };

    return await step.run('evaluate-deterministic-decision', async () => {
      return await runAiDecisionForInterview({
        userId: data.userId,
        interview: data.interview,
        trigger: data.trigger,
      });
    });
  }
);

export const inngestFunctions = [resumeIngestedFn, verifyLinkedinFn, makeDecisionFn];
