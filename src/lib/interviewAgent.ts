import {
  enforceOneSentenceQuestion,
  sanitizeAiTextWithSpeakName,
  speakableName,
} from '../../shared/speakableName';
import {
  CompanyInfo,
  InterviewEvaluationReport,
  InterviewMode,
  InterviewQuestionItem,
  InterviewTranscriptEntry,
  JobDescription,
  ParsedResume,
} from '../types/ats';
import { authFetch } from './storage';
import { safeParseJsonResponse } from './utils';

export function buildInstantInterviewPlan(params: {
  company: CompanyInfo;
  jd: JobDescription;
  mode: InterviewMode;
  resume: ParsedResume;
  preferredName?: string;
}): InterviewQuestionItem[] {
  const realProject = params.resume.projects[0]?.name;
  const realRole = params.resume.experience[0]
    ? `${params.resume.experience[0].title} at ${params.resume.experience[0].company}`
    : null;
  const jdSkills = params.jd.requiredSkills;
  const firstName = speakableName(params.resume.name, params.preferredName);
  const greetingPrefix = firstName !== 'there' ? `Hi ${firstName}, ` : '';

  return [
    {
      id: 'q1',
      category: 'Project-Based',
      question: realProject
        ? `${greetingPrefix}tell me about the problem and key architectural trade-offs in "${realProject}" from your resume?`
        : `${greetingPrefix}walk me through the most impactful technical project you built recently and the trade-offs you made?`,
      focusArea: 'Projects & Architecture',
      difficulty: 'Medium',
      source: realProject
        ? `From your resume: ${realProject}`
        : 'From your resume: Recent project experience',
    },
    {
      id: 'q2',
      category: 'Project-Based',
      question: realRole
        ? `In your role as ${realRole}, how did you diagnose and verify your toughest bottleneck?`
        : `How do you test and debug code built with ${params.resume.skills.slice(0, 3).join(', ') || 'your core stack'} before release?`,
      focusArea: 'Experience Deep Dive',
      difficulty: 'Medium',
      source: realRole
        ? `From your resume: ${realRole}`
        : `From your resume: ${params.resume.skills[0] || 'Core stack'}`,
    },
    {
      id: 'q3',
      category: 'Technical',
      question: `How have you applied ${jdSkills[0] || 'core engineering'} in a real project or production workflow?`,
      focusArea: jdSkills[0] || 'Core Technical',
      difficulty: 'Medium',
      source: `From the role: ${jdSkills[0] || params.jd.title}`,
    },
    {
      id: 'q4',
      category: 'Technical',
      question: `How would you design a reliable service using ${jdSkills[1] || jdSkills[0] || 'modern APIs'} and ${jdSkills[2] || 'structured persistence'}?`,
      focusArea: jdSkills[1] || 'System Design',
      difficulty: 'Hard',
      source: `From the role: ${jdSkills[1] || jdSkills[0] || 'Architecture'}`,
    },
    {
      id: 'q5',
      category: 'Scenario',
      question: `If a new ${params.jd.title} release at ${params.company.name} caused a sudden latency spike, how would you isolate and fix it?`,
      focusArea: 'Production Triage',
      difficulty: 'Hard',
      source: `From the role: ${params.jd.title} reliability`,
    },
    {
      id: 'q6',
      category: 'Scenario',
      question: `When scope shifts mid-sprint on a feature, how do you prioritize technical trade-offs and align with stakeholders?`,
      focusArea: 'Delivery & Trade-offs',
      difficulty: 'Medium',
      source: `From the role: ${params.company.name} delivery`,
    },
    {
      id: 'q7',
      category: 'Behavioral',
      question: `Tell me about a time you disagreed on a technical approach or owned an ambiguous task from start to finish?`,
      focusArea: 'Ownership & Collaboration',
      difficulty: 'Medium',
      source: `From the role: ${params.company.name} ownership`,
    },
    {
      id: 'q8',
      category: 'Behavioral',
      question: `Describe a time you received tough technical feedback and what changed in your workflow afterward?`,
      focusArea: 'Growth & Communication',
      difficulty: 'Medium',
      source: `From the role: ${params.company.name} collaboration`,
    },
  ];
}

export async function generateInterviewPlan(params: {
  company: CompanyInfo;
  jd: JobDescription;
  mode: InterviewMode;
  resume: ParsedResume;
  preferredName?: string;
}): Promise<InterviewQuestionItem[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);
  const speakName = speakableName(params.resume.name, params.preferredName);

  try {
    const res = await authFetch('/api/gemini/interview-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        companyName: params.company.name,
        companyIndustry: params.company.industry,
        roleTitle: params.jd.title,
        requiredSkills: params.jd.requiredSkills,
        jdSummary: params.jd.summary,
        mode: params.mode,
        displayName: params.resume.name,
        speakName,
        preferredName: params.preferredName,
        candidateResume: {
          name: params.resume.name,
          currentTitle: params.resume.currentTitle,
          yearsOfExperience: params.resume.yearsOfExperience,
          skills: params.resume.skills.slice(0, 20),
          experience: params.resume.experience.slice(0, 5).map((e) => ({
            title: e.title,
            company: e.company,
            description: e.description,
          })),
          projects: params.resume.projects.slice(0, 5).map((p) => ({
            name: p.name,
            description: p.description,
            technologies: p.technologies,
          })),
        },
      }),
    });
    window.clearTimeout(timeoutId);

    if (res.ok) {
      const parsed = await safeParseJsonResponse<{ questions?: InterviewQuestionItem[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data.questions) && parsed.data.questions.length >= 6) {
        return parsed.data.questions.slice(0, 8);
      }
    }
  } catch {
    window.clearTimeout(timeoutId);
  }

  return buildInstantInterviewPlan(params);
}

export async function runAdaptiveInterviewTurn(params: {
  companyName: string;
  roleTitle: string;
  mode: InterviewMode;
  currentQuestion: string;
  nextQuestion: string | null;
  candidateAnswer: string;
  followUpCount: number;
  candidateSkills: string[];
  displayName?: string | null;
  preferredName?: string;
}): Promise<{ action: 'follow_up' | 'next'; difficultyAdjustment: string; aiReply: string }> {
  const safeSpeakName = speakableName(params.displayName, params.preferredName);
  const words = params.candidateAnswer.trim().split(/\s+/).filter(Boolean).length;
  if (words < 10 && params.followUpCount === 0) {
    return {
      action: 'follow_up',
      difficultyAdjustment: 'same',
      aiReply:
        safeSpeakName !== 'there'
          ? `Thanks ${safeSpeakName}, could you share one concrete example or technical detail from that work?`
          : 'Could you share one concrete example or technical detail from that work?',
    };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);

  try {
    const res = await authFetch('/api/gemini/interview-turn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        ...params,
        displayName: params.displayName || undefined,
        speakName: safeSpeakName,
        preferredName: params.preferredName,
      }),
    });
    window.clearTimeout(timeoutId);

    if (res.ok) {
      const parsed = await safeParseJsonResponse<{
        action?: string;
        difficultyAdjustment?: string;
        aiReply?: string;
      }>(res);
      if (parsed.ok && parsed.data.aiReply) {
        const sanitized = sanitizeAiTextWithSpeakName(
          parsed.data.aiReply,
          params.displayName,
          safeSpeakName
        );
        const action =
          parsed.data.action === 'follow_up' && params.followUpCount === 0 ? 'follow_up' : 'next';
        return {
          action,
          difficultyAdjustment: parsed.data.difficultyAdjustment || 'same',
          aiReply:
            action === 'follow_up' || params.nextQuestion
              ? enforceOneSentenceQuestion(sanitized) || sanitized
              : sanitized,
        };
      }
    }
  } catch {
    window.clearTimeout(timeoutId);
  }

  const sanitizedNext = params.nextQuestion
    ? enforceOneSentenceQuestion(
        sanitizeAiTextWithSpeakName(params.nextQuestion, params.displayName, safeSpeakName)
      )
    : null;

  return {
    action: 'next',
    difficultyAdjustment: 'same',
    aiReply: sanitizedNext
      ? `Thank you for explaining that — ${sanitizedNext}`
      : `Thank you ${safeSpeakName !== 'there' ? safeSpeakName : 'for your time'} for completing the interview today, and your report is being prepared now.`,
  };
}

export async function evaluateInterviewTranscript(params: {
  companyName: string;
  roleTitle: string;
  mode: InterviewMode;
  requiredSkills: string[];
  jdSummary?: string;
  responsibilities?: string[];
  questions: InterviewQuestionItem[];
  transcript: InterviewTranscriptEntry[];
  resume?: ParsedResume | null;
  timeTakenSeconds: number;
  questionsAskedCount?: number;
  displayName?: string | null;
  preferredName?: string;
}): Promise<InterviewEvaluationReport> {
  const nonSkippedTurns = params.transcript.filter(
    (t) => t.speaker === 'Candidate' && !t.skipped && !/^\[?skipped\]?$/i.test(t.text.trim())
  );
  const questionsAnswered = nonSkippedTurns.length;
  const safeSpeakName = speakableName(params.displayName || params.resume?.name, params.preferredName);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45000);

  let res: Response;
  try {
    res = await authFetch('/api/gemini/interview-evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        companyName: params.companyName,
        roleTitle: params.roleTitle,
        mode: params.mode,
        requiredSkills: params.requiredSkills,
        jdSummary: params.jdSummary || '',
        responsibilities: params.responsibilities || [],
        questions: params.questions,
        transcript: params.transcript.map((t) => ({
          id: t.id,
          speaker: t.speaker,
          text: t.text,
          timestamp: t.timestamp,
          via: t.via,
          questionIndex: t.questionIndex,
          durationSeconds: t.durationSeconds,
          skipped: t.skipped,
        })),
        candidateResume: params.resume
          ? {
              name: params.resume.name,
              currentTitle: params.resume.currentTitle,
              yearsOfExperience: params.resume.yearsOfExperience,
              skills: params.resume.skills,
              experience: params.resume.experience,
              projects: params.resume.projects,
              education: params.resume.education,
            }
          : null,
        timeTakenSeconds: params.timeTakenSeconds,
        questionsAnswered,
        questionsAskedCount: params.questionsAskedCount,
        displayName: params.displayName || params.resume?.name || undefined,
        speakName: safeSpeakName,
      }),
    });
  } finally {
    window.clearTimeout(timeoutId);
  }

  const parsed = await safeParseJsonResponse<{
    report?: InterviewEvaluationReport;
    error?: string;
    validationErrors?: string[];
  }>(res);

  if (!parsed.ok) {
    throw new Error(parsed.error || 'Failed to parse interview evaluation response.');
  }

  if (!res.ok || !parsed.data.report || typeof parsed.data.report.overallScore !== 'number') {
    throw new Error(
      parsed.data.error ||
        'Could not generate an evidence-based evaluation report right now. Please retry.'
    );
  }

  return parsed.data.report;
}
