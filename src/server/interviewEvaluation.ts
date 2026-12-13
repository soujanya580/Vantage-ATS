import { GoogleGenAI, Type } from '@google/genai';
import {
  CRITERION_NAMES,
  StructuredInterviewReportSchema,
  validateInterviewReportQuality,
  type StructuredInterviewReport,
} from '../../shared/interviewReportSchema';
import type {
  InterviewEvaluationReport,
  InterviewQuestionItem,
  InterviewTranscriptEntry,
} from '../types/ats';

export interface EvaluateInterviewInput {
  companyName: string;
  roleTitle: string;
  mode: string;
  requiredSkills: string[];
  jdSummary?: string;
  responsibilities?: string[];
  questions?: InterviewQuestionItem[];
  transcript: InterviewTranscriptEntry[];
  candidateResume?: {
    name?: string | null;
    currentTitle?: string | null;
    yearsOfExperience?: number | null;
    skills?: string[];
    experience?: Array<{
      title: string;
      company: string;
      startDate?: string | null;
      endDate?: string | null;
      description?: string | null;
    }>;
    projects?: Array<{
      name: string;
      description?: string | null;
      technologies?: string[];
    }>;
    education?: Array<{
      degree: string;
      institution: string;
      year?: string | null;
    }>;
  } | null;
  timeTakenSeconds: number;
  questionsAnswered?: number;
  questionsAskedCount?: number;
  displayName?: string;
  speakName?: string;
}

export class InterviewEvaluationValidationError extends Error {
  status = 422;
  details: string[];

  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'InterviewEvaluationValidationError';
    this.details = details;
  }
}

type GenerateFn = (
  ai: GoogleGenAI,
  buildRequest: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) => Promise<{ text?: string }>;

interface AlignedQuestionRecord {
  number: number;
  question: string;
  topic: string;
  category: string;
  suggestedSource: string;
  answers: Array<{
    text: string;
    durationSeconds?: number;
    via?: 'voice' | 'text';
    skipped?: boolean;
  }>;
  rawAnswer: string;
  skipped: boolean;
}

function clampScore(n: number, max = 100): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n)));
}

function truncateWords(text: string, maxWords: number, maxChars = 220): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const words = cleaned.split(' ');
  const sliced = words.slice(0, maxWords).join(' ');
  if (sliced.length <= maxChars) return sliced;
  return sliced.slice(0, Math.max(10, maxChars - 3)).trimEnd() + '...';
}

function capText(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, Math.max(12, maxChars - 3)).trimEnd() + '...';
}

function stripBannedPhrases(text: string): string {
  return text
    .replace(/\bgood communication\b/gi, 'clear technical articulation')
    .replace(/\bgreat job\b/gi, 'solid response')
    .replace(/\bneeds more practice\b/gi, 'would benefit from deeper technical examples')
    .replace(/\bimprove technical skills\b/gi, 'strengthen applied implementation depth')
    .replace(/\bwork harder\b/gi, 'focus preparation on core concepts')
    .replace(/\bkeep practicing\b/gi, 'rehearse structured trade-off examples');
}

function capSentences(text: string, maxSentences = 3, maxChars = 520): string {
  const clean = stripBannedPhrases(text).replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const protectedStr = clean
    .replace(/\b(e\.g|i\.e|etc|vs|Dr|Mr|Ms|Mrs|Prof|Inc|Ltd)\./gi, '$1<dot>')
    .replace(/\b(Node|Next|React|Vue|Angular|Express|Nest|Three|Chart|Socket|D3)\.js\b/gi, '$1<dot>js')
    .replace(/(\d)\.(\d)/g, '$1<dot>$2')
    .replace(/(^|\s)(\d{1,2})\.\s+/g, '$1$2<dot> ');

  const sentences = protectedStr
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/<dot>/g, '.').trim())
    .filter(Boolean);

  const joined = sentences.slice(0, maxSentences).join(' ');
  return capText(joined || clean, maxChars);
}

function extractGroundedQuote(
  questionNumber: number,
  aligned: AlignedQuestionRecord[]
): string {
  const row = aligned.find((a) => a.number === questionNumber && !a.skipped);
  const poolRow = row || aligned.find((a) => !a.skipped);
  if (!poolRow || !poolRow.rawAnswer.trim()) {
    return 'No spoken or typed answer recorded';
  }
  const quote = truncateWords(poolRow.rawAnswer, 18, 200);
  if (quote.length >= 3) return quote;
  return `${quote} response`.trim();
}

export function buildAlignedQuestionRecords(input: EvaluateInterviewInput): AlignedQuestionRecord[] {
  const transcript = Array.isArray(input.transcript) ? input.transcript : [];
  const planned = Array.isArray(input.questions) ? input.questions : [];

  const aiPrompts = transcript.filter((t) => t.speaker === 'AI Interviewer');
  const candidateTurns = transcript.filter((t) => t.speaker === 'Candidate');

  const maxIdxInTranscript = transcript.reduce((max, t) => {
    return typeof t.questionIndex === 'number' && t.questionIndex > max ? t.questionIndex : max;
  }, -1);

  let totalCount: number;
  if (typeof input.questionsAskedCount === 'number' && input.questionsAskedCount >= 1) {
    totalCount = Math.min(
      Math.max(planned.length, aiPrompts.length, maxIdxInTranscript + 1, 1),
      Math.max(input.questionsAskedCount, maxIdxInTranscript + 1)
    );
  } else if (maxIdxInTranscript >= 0 && planned.length > 0) {
    totalCount = Math.min(planned.length, Math.max(maxIdxInTranscript + 1, 1));
  } else {
    totalCount = Math.max(planned.length, Math.min(8, Math.max(1, aiPrompts.length)));
  }

  const aligned: AlignedQuestionRecord[] = [];

  for (let idx = 0; idx < totalCount; idx += 1) {
    const qObj = planned[idx];
    const matchingTurns = candidateTurns.filter((t) => t.questionIndex === idx);
    const fallbackTurn =
      matchingTurns.length === 0 &&
      candidateTurns[idx] &&
      candidateTurns[idx].questionIndex === undefined
        ? [candidateTurns[idx]]
        : [];
    const answersForQ = (matchingTurns.length > 0 ? matchingTurns : fallbackTurn).map((t) => ({
      text: (t.text || '').trim(),
      durationSeconds: typeof t.durationSeconds === 'number' ? t.durationSeconds : undefined,
      via: t.via,
      skipped: Boolean(t.skipped) || /^\[?skipped\]?$/i.test((t.text || '').trim()),
    }));

    const isSkipped =
      answersForQ.length === 0 || answersForQ.every((a) => a.skipped || !a.text);

    const matchingAiPrompt = aiPrompts.find((p) => p.questionIndex === idx);
    const promptText =
      qObj?.question ||
      matchingAiPrompt?.text ||
      aiPrompts[idx]?.text ||
      `Interview Question ${idx + 1}`;
    const topic = qObj?.focusArea || qObj?.category || 'Role competencies';
    const category = qObj?.category || 'Technical';
    const suggestedSource =
      qObj?.source && (/^from your resume:/i.test(qObj.source) || /^from the role:/i.test(qObj.source))
        ? qObj.source
        : category === 'Project-Based'
        ? `From your resume: ${topic}`
        : `From the role: ${topic}`;

    const nonSkippedTexts = answersForQ
      .filter((a) => !a.skipped && a.text)
      .map((a) => a.text);
    const rawAnswer = isSkipped
      ? answersForQ.length > 0
        ? '[Skipped]'
        : 'No answer provided (question skipped or session ended early).'
      : nonSkippedTexts.join(' | ');

    aligned.push({
      number: idx + 1,
      question: promptText,
      topic,
      category,
      suggestedSource,
      answers: answersForQ,
      rawAnswer,
      skipped: isSkipped,
    });
  }

  return aligned;
}

function normalizeStructuredReport(
  raw: Record<string, unknown>,
  aligned: AlignedQuestionRecord[],
  input: EvaluateInterviewInput
): StructuredInterviewReport {
  const totalQ = Math.max(1, aligned.length);
  const answeredRows = aligned.filter((q) => !q.skipped);
  const answeredCount = answeredRows.length;
  const isShortInterview = answeredCount < 3;

  // 1. Normalize overall
  const rawOverall = (raw.overall && typeof raw.overall === 'object' ? raw.overall : {}) as Record<
    string,
    unknown
  >;
  const overallScore = clampScore(Number(rawOverall.score ?? 0), 100);
  const recRaw = String(rawOverall.recommendation || '').toLowerCase();
  const recommendation: 'Strong' | 'Good' | 'Needs improvement' =
    recRaw.includes('strong')
      ? 'Strong'
      : recRaw.includes('good')
      ? 'Good'
      : recRaw.includes('need')
      ? 'Needs improvement'
      : overallScore >= 78
      ? 'Strong'
      : overallScore >= 55
      ? 'Good'
      : 'Needs improvement';

  let overallReason = capSentences(
    String(
      rawOverall.reason ||
        `Candidate answered ${answeredCount} of ${totalQ} interview questions for ${input.roleTitle} at ${input.companyName}.`
    ),
    3,
    580
  );
  if (
    isShortInterview &&
    !/short|fewer|only\s+\d+|limited|skipped|incomplete|one\s+question|two\s+question/i.test(
      overallReason
    )
  ) {
    overallReason = capText(
      `Short interview: only ${answeredCount} of ${totalQ} questions were answered. ${overallReason}`,
      580
    );
  }
  if (overallReason.length < 20) {
    overallReason = `Candidate answered ${answeredCount} of ${totalQ} questions during the ${input.mode} interview for ${input.roleTitle} at ${input.companyName}.`;
  }

  // 2. Normalize criteria (must be all 5)
  const rawCriteria = Array.isArray(raw.criteria) ? (raw.criteria as Array<Record<string, unknown>>) : [];
  const criteriaByName = new Map<string, { score: number; justification: string }>();
  for (const item of rawCriteria) {
    const nameStr = String(item?.name || '').trim().toLowerCase();
    const matchedName = CRITERION_NAMES.find((cn) => cn.toLowerCase() === nameStr);
    if (matchedName && !criteriaByName.has(matchedName)) {
      const just = capSentences(
        String(
          item.justification ||
            `Evaluated ${matchedName.toLowerCase()} across ${answeredCount} answered response(s) for ${input.roleTitle}.`
        ),
        3,
        580
      );
      criteriaByName.set(matchedName, {
        score: clampScore(Number(item.score ?? overallScore), 100),
        justification:
          just.length >= 15
            ? just
            : `Evaluated ${matchedName.toLowerCase()} based on the candidate's transcript for ${input.roleTitle}.`,
      });
    }
  }
  const criteria = CRITERION_NAMES.map((name) => {
    const existing = criteriaByName.get(name);
    if (existing) return { name, ...existing };
    return {
      name,
      score: overallScore,
      justification: `Assessed ${name.toLowerCase()} from ${answeredCount} of ${totalQ} question responses against ${input.roleTitle} requirements.`,
    };
  });

  // 3. Normalize strengths
  const rawStrengths = Array.isArray(raw.strengths)
    ? (raw.strengths as Array<Record<string, unknown>>)
    : [];
  const targetMaxStrengths = isShortInterview ? 2 : 5;
  const targetMinStrengths = isShortInterview ? 1 : 3;
  const seenStrengthTitles = new Set<string>();
  const normalizedStrengths: StructuredInterviewReport['strengths'] = [];

  for (const s of rawStrengths) {
    if (normalizedStrengths.length >= targetMaxStrengths) break;
    const rawQNum = Number(s?.questionNumber ?? 1);
    const qNum =
      Number.isInteger(rawQNum) && rawQNum >= 1 && rawQNum <= totalQ
        ? rawQNum
        : answeredRows[0]?.number || 1;
    let title = capText(stripBannedPhrases(String(s?.title || `Response highlight (Q${qNum})`)), 135);
    if (title.length < 4) title = `Technical response on Q${qNum}`;
    const titleKey = title.toLowerCase();
    if (seenStrengthTitles.has(titleKey)) {
      title = capText(`${title} (Q${qNum})`, 135);
    }
    seenStrengthTitles.add(title.toLowerCase());

    let answerQuote = truncateWords(String(s?.answerQuote || ''), 19, 220);
    if (answerQuote.length < 3) {
      answerQuote = extractGroundedQuote(qNum, aligned);
    }
    // Check if quote matches transcript; if Gemini paraphrased slightly off, ground it verbatim
    const testCandidateAnswers = aligned.map((a) => ({
      questionNumber: a.number,
      text: a.rawAnswer,
      skipped: a.skipped,
    }));
    const preCheck = validateInterviewReportQuality(
      {
        overall: { score: overallScore, recommendation, reason: overallReason },
        criteria,
        strengths: [
          {
            title,
            questionNumber: qNum,
            answerQuote,
            evidence: 'Grounded response check',
            whyItMatters: 'Relevant to role competencies',
            relatedSkill: 'Core competency',
          },
        ],
        improvements: [
          {
            title: 'Depth check',
            questionNumber: 1,
            whatHappened: 'Placeholder check item for validation.',
            whyItMatters: 'Supports role evaluation.',
            howToImprove: ['Review core concept details.', 'Practice concise examples.'],
            practiceTask: 'Spend 15 minutes reviewing core concepts from the JD.',
            relatedSkill: 'Core skill',
          },
        ],
        questions: aligned.map((a) => ({
          number: a.number,
          question: a.question,
          topic: a.topic,
          source: a.suggestedSource,
          answerSummary: 'Candidate provided response during interview.',
          answerQuote: '',
          score: 5,
          scoreReason: 'Evaluated from transcript.',
          whatWentWell: 'Attempted question.',
          whatWasMissing: 'Additional depth.',
          missingConcepts: [],
          betterAnswerOutline: ['State context clearly.', 'Explain concrete implementation.'],
          followUpTip: 'Include specific metrics when available.',
        })),
        nextSteps: [
          'Review JD technical skills carefully.',
          'Practice STAR examples from past projects.',
          'Prepare concise architecture trade-off explanations.',
        ],
      },
      {
        questionsAskedCount: totalQ,
        answeredCount,
        candidateAnswers: testCandidateAnswers,
      }
    );
    if (
      !preCheck.ok &&
      preCheck.errors.some((e) => e.includes('not grounded in the candidate'))
    ) {
      answerQuote = extractGroundedQuote(qNum, aligned);
    }

    let evidence = capSentences(
      String(s?.evidence || `Addressed Q${qNum} with concrete technical context.`),
      3,
      580
    );
    if (evidence.length < 15) {
      evidence = `Provided relevant technical detail while answering Q${qNum}.`;
    }
    let whyItMatters = capSentences(
      String(
        s?.whyItMatters ||
          `Supports day-to-day execution for the ${input.roleTitle} role at ${input.companyName}.`
      ),
      2,
      430
    );
    if (whyItMatters.length < 12) {
      whyItMatters = `Aligns directly with ${input.roleTitle} responsibilities.`;
    }
    const relatedSkill = capText(
      String(s?.relatedSkill || aligned[qNum - 1]?.topic || input.requiredSkills[0] || 'Engineering'),
      95
    );

    normalizedStrengths.push({
      title,
      questionNumber: qNum,
      answerQuote,
      evidence,
      whyItMatters,
      relatedSkill: relatedSkill.length >= 2 ? relatedSkill : 'Engineering',
    });
  }

  // Ensure minimum strengths count from real transcript rows if needed
  let sFallbackCursor = 0;
  while (normalizedStrengths.length < targetMinStrengths) {
    const row = answeredRows[sFallbackCursor % Math.max(1, answeredRows.length)] || aligned[0];
    sFallbackCursor += 1;
    const candidateSkill =
      input.requiredSkills[(sFallbackCursor - 1) % Math.max(1, input.requiredSkills.length)] ||
      row.topic;
    let title = capText(
      answeredCount === 0
        ? `Session participation on Q${row.number}`
        : `Relevant experience shared in Q${row.number} (${row.topic})`,
      135
    );
    if (seenStrengthTitles.has(title.toLowerCase())) {
      title = capText(`${title} #${sFallbackCursor}`, 135);
    }
    seenStrengthTitles.add(title.toLowerCase());
    normalizedStrengths.push({
      title,
      questionNumber: row.number,
      answerQuote: extractGroundedQuote(row.number, aligned),
      evidence:
        answeredCount === 0
          ? `Candidate joined the ${input.mode} session for ${input.roleTitle}; all questions were skipped.`
          : `Candidate addressed Q${row.number} (${row.topic}) drawing on their background.`,
      whyItMatters: `Relevant to ${candidateSkill} expectations in the ${input.roleTitle} JD.`,
      relatedSkill: capText(candidateSkill, 95) || 'Engineering',
    });
  }

  // 4. Normalize improvements
  const rawImprovements = Array.isArray(raw.improvements)
    ? (raw.improvements as Array<Record<string, unknown>>)
    : [];
  const targetMaxImp = isShortInterview ? 2 : 5;
  const targetMinImp = isShortInterview ? 1 : 3;
  const seenImpTitles = new Set<string>();
  const normalizedImprovements: StructuredInterviewReport['improvements'] = [];

  for (const imp of rawImprovements) {
    if (normalizedImprovements.length >= targetMaxImp) break;
    const rawQNum = Number(imp?.questionNumber ?? 1);
    const qNum =
      Number.isInteger(rawQNum) && rawQNum >= 1 && rawQNum <= totalQ ? rawQNum : 1;
    let title = capText(stripBannedPhrases(String(imp?.title || `Expand detail on Q${qNum}`)), 135);
    if (title.length < 4) title = `Deepen answer on Q${qNum}`;
    if (seenImpTitles.has(title.toLowerCase())) {
      title = capText(`${title} (Q${qNum})`, 135);
    }
    seenImpTitles.add(title.toLowerCase());

    let whatHappened = capSentences(
      String(
        imp?.whatHappened ||
          `In Q${qNum}, the answer omitted concrete implementation trade-offs or measurable outcomes.`
      ),
      3,
      580
    );
    if (whatHappened.length < 15) {
      whatHappened = `Response to Q${qNum} lacked deeper implementation specifics and metrics.`;
    }
    let whyItMatters = capSentences(
      String(
        imp?.whyItMatters ||
          `The ${input.roleTitle} role at ${input.companyName} relies on clear architectural reasoning.`
      ),
      2,
      430
    );
    if (whyItMatters.length < 12) {
      whyItMatters = `Important for ${input.roleTitle} execution at ${input.companyName}.`;
    }

    const rawSteps = Array.isArray(imp?.howToImprove)
      ? (imp.howToImprove as unknown[]).map((x) => capText(stripBannedPhrases(String(x || '')), 300)).filter((x) => x.length >= 8)
      : [];
    while (rawSteps.length < 2) {
      rawSteps.push(
        rawSteps.length === 0
          ? `Use the STAR or Problem -> Design -> Trade-off structure when answering Q${qNum} topics.`
          : `Include concrete edge cases, constraints, and verification steps for ${aligned[qNum - 1]?.topic || input.roleTitle}.`
      );
    }

    let practiceTask = capText(
      stripBannedPhrases(
        String(
          imp?.practiceTask ||
            `Spend 20 minutes writing a concise bullet outline of key trade-offs for ${aligned[qNum - 1]?.topic || input.requiredSkills[0] || input.roleTitle}.`
        )
      ),
      430
    );
    if (practiceTask.length < 15) {
      practiceTask = `Spend 20 minutes practicing a structured response for ${aligned[qNum - 1]?.topic || input.roleTitle}.`;
    }

    const relatedSkill = capText(
      String(imp?.relatedSkill || aligned[qNum - 1]?.topic || input.requiredSkills[0] || 'Engineering'),
      95
    );

    normalizedImprovements.push({
      title,
      questionNumber: qNum,
      whatHappened,
      whyItMatters,
      howToImprove: rawSteps.slice(0, 4),
      practiceTask,
      relatedSkill: relatedSkill.length >= 2 ? relatedSkill : 'Engineering',
    });
  }

  let impFallbackCursor = 0;
  while (normalizedImprovements.length < targetMinImp) {
    const row = aligned.find((a) => a.skipped) || aligned[impFallbackCursor % aligned.length];
    impFallbackCursor += 1;
    const skill =
      input.requiredSkills[(impFallbackCursor - 1) % Math.max(1, input.requiredSkills.length)] ||
      row.topic;
    let title = capText(
      row.skipped
        ? `Complete response for Q${row.number} (${row.topic})`
        : `Add deeper metrics & trade-offs in Q${row.number}`,
      135
    );
    if (seenImpTitles.has(title.toLowerCase())) {
      title = capText(`${title} #${impFallbackCursor}`, 135);
    }
    seenImpTitles.add(title.toLowerCase());
    normalizedImprovements.push({
      title,
      questionNumber: row.number,
      whatHappened: row.skipped
        ? `Q${row.number} (${row.topic}) was skipped, leaving ${skill} depth unverified.`
        : `Q${row.number} answer could include concrete trade-offs, edge cases, and measurable results.`,
      whyItMatters: `The ${input.roleTitle} role requires demonstrating applied depth in ${skill}.`,
      howToImprove: [
        `Prepare a 90-second structured explanation covering problem, design choice, and trade-offs for ${skill}.`,
        'State one specific failure mode or verification check you used or would apply in production.',
      ],
      practiceTask: `Spend 20 minutes outlining one concrete ${skill} example from your experience with measurable outcomes.`,
      relatedSkill: capText(skill, 95) || 'Engineering',
    });
  }

  // 5. Normalize per-question feedback (guarantee 1..totalQ coverage)
  const rawQuestions = Array.isArray(raw.questions)
    ? (raw.questions as Array<Record<string, unknown>>)
    : [];
  const byQNumber = new Map<number, Record<string, unknown>>();
  for (const rq of rawQuestions) {
    const n = Number(rq?.number);
    if (Number.isInteger(n) && n >= 1 && n <= totalQ && !byQNumber.has(n)) {
      byQNumber.set(n, rq);
    }
  }

  const normalizedQuestions: StructuredInterviewReport['questions'] = aligned.map((row) => {
    const rq = byQNumber.get(row.number);
    let source = String(rq?.source || row.suggestedSource).trim();
    if (
      !/^from your resume:/i.test(source) &&
      !/^from the role:/i.test(source)
    ) {
      source = row.suggestedSource;
    }
    source = capText(source, 230);

    const rawAnswerSummary = String(rq?.answerSummary || '').trim();
    const answerSummary = capText(
      row.skipped
        ? 'Candidate skipped this question without providing an answer.'
        : rawAnswerSummary.length >= 8
        ? rawAnswerSummary
        : `Candidate answered: ${truncateWords(row.rawAnswer, 35, 280)}`,
      580
    );

    const answerQuote = row.skipped
      ? ''
      : truncateWords(String(rq?.answerQuote || row.rawAnswer), 22, 240);

    const score = row.skipped
      ? 0
      : Math.max(0, Math.min(10, Math.round(Number(rq?.score ?? 6) * 10) / 10));

    let scoreReason = capText(
      stripBannedPhrases(
        String(
          rq?.scoreReason ||
            (row.skipped
              ? 'No response was recorded for this question.'
              : `Scored ${score}/10 based on relevance and technical depth in the candidate's answer.`)
        )
      ),
      400
    );
    if (scoreReason.length < 8) {
      scoreReason = `Evaluated at ${score}/10 from transcript evidence.`;
    }

    let whatWentWell = capSentences(
      String(
        rq?.whatWentWell ||
          (row.skipped
            ? 'N/A — question was skipped.'
            : 'Candidate addressed the core prompt using relevant terminology from their background.')
      ),
      3,
      530
    );
    if (whatWentWell.length < 4) whatWentWell = 'N/A — skipped.';

    let whatWasMissing = capSentences(
      String(
        rq?.whatWasMissing ||
          (row.skipped
            ? `No answer provided for ${row.topic}, leaving expected ${input.roleTitle} depth unassessed.`
            : 'Could expand further on edge cases, trade-offs, and measurable outcomes.')
      ),
      3,
      530
    );
    if (whatWasMissing.length < 4) {
      whatWasMissing = 'Missing concrete trade-offs and measurable outcomes.';
    }

    const missingConcepts = Array.isArray(rq?.missingConcepts)
      ? (rq.missingConcepts as unknown[])
          .map((c) => capText(String(c || ''), 110))
          .filter((c) => c.length >= 2)
          .slice(0, 8)
      : row.skipped
      ? input.requiredSkills.slice(0, 3)
      : [];

    const outlineRaw = Array.isArray(rq?.betterAnswerOutline)
      ? (rq.betterAnswerOutline as unknown[])
          .map((b) => capText(stripBannedPhrases(String(b || '')), 300))
          .filter((b) => b.length >= 6)
      : [];
    while (outlineRaw.length < 2) {
      outlineRaw.push(
        outlineRaw.length === 0
          ? `Open with a direct summary addressing ${row.topic} in the context of ${input.roleTitle}.`
          : `Explain concrete implementation details, trade-offs, and verification steps using ${input.requiredSkills[0] || row.topic}.`
      );
    }

    let followUpTip = capText(
      stripBannedPhrases(
        String(
          rq?.followUpTip ||
            `Be ready to explain one production trade-off or failure scenario related to ${row.topic}.`
        )
      ),
      400
    );
    if (followUpTip.length < 8) {
      followUpTip = `Prepare a concrete trade-off example for ${row.topic}.`;
    }

    return {
      number: row.number,
      question: capText(String(rq?.question || row.question), 540),
      topic: capText(String(rq?.topic || row.topic), 115) || 'Role competency',
      source,
      answerSummary: answerSummary.length >= 8 ? answerSummary : 'No substantive answer provided.',
      answerQuote,
      score,
      scoreReason,
      whatWentWell,
      whatWasMissing,
      missingConcepts,
      betterAnswerOutline: outlineRaw.slice(0, 4),
      followUpTip,
    };
  });

  // 6. Normalize nextSteps (3..5 items)
  const rawSteps = Array.isArray(raw.nextSteps)
    ? (raw.nextSteps as unknown[])
        .map((s) => capText(stripBannedPhrases(String(s || '')), 300))
        .filter((s) => s.length >= 10)
    : [];
  const defaultNextSteps = [
    `Review the core ${input.roleTitle} JD skills (${input.requiredSkills.slice(0, 4).join(', ') || 'system architecture & debugging'}) and map each to one project example.`,
    'Practice structuring technical and behavioral answers cleanly with Problem -> Action -> Trade-offs -> Measurable Result.',
    'Prepare concise explanations for edge cases, error handling, and production verification on your top resume projects.',
  ];
  while (rawSteps.length < 3) {
    rawSteps.push(defaultNextSteps[rawSteps.length] || defaultNextSteps[0]);
  }

  return {
    overall: {
      score: overallScore,
      recommendation,
      reason: overallReason,
    },
    criteria,
    strengths: normalizedStrengths,
    improvements: normalizedImprovements,
    questions: normalizedQuestions,
    nextSteps: rawSteps.slice(0, 5),
  };
}

function mapStructuredToEvaluationReport(
  structured: StructuredInterviewReport,
  input: EvaluateInterviewInput,
  aligned: AlignedQuestionRecord[],
  isShortInterview: boolean
): InterviewEvaluationReport {
  const byCriterion = new Map<string, number>();
  for (const c of structured.criteria) {
    byCriterion.set(c.name, clampScore(c.score, 100));
  }

  const answeredCount = aligned.filter((q) => !q.skipped).length;
  const overallScore = clampScore(structured.overall.score, 100);

  return {
    overallScore,
    technicalKnowledge: byCriterion.get('Technical knowledge') ?? overallScore,
    communication: byCriterion.get('Communication') ?? overallScore,
    problemSolving: byCriterion.get('Problem solving') ?? overallScore,
    roleFit: byCriterion.get('Role fit') ?? overallScore,
    recommendation: structured.overall.recommendation,
    strengths: structured.strengths.map(
      (s) => `${s.title} (Q${s.questionNumber}): ${s.evidence}`
    ),
    areasToImprove: structured.improvements.map(
      (imp) => `${imp.title} (Q${imp.questionNumber}): ${imp.whatHappened}`
    ),
    perQuestionFeedback: structured.questions.map((q) => {
      const alignedRow = aligned.find((a) => a.number === q.number);
      const rawAnswer = alignedRow?.rawAnswer || q.answerSummary;
      return {
        question: q.question,
        candidateAnswer: rawAnswer,
        feedback: `${q.whatWentWell} ${q.whatWasMissing}`.trim(),
        idealAnswerHint: q.betterAnswerOutline.join(' • '),
        score: clampScore(q.score * 10, 100),
      };
    }),
    timeTakenSeconds: Math.max(0, Math.round(input.timeTakenSeconds || 0)),
    questionsAnswered:
      typeof input.questionsAnswered === 'number' ? input.questionsAnswered : answeredCount,
    evaluatedAt: new Date().toISOString(),
    overall: {
      score: overallScore,
      recommendation: structured.overall.recommendation,
      reason: structured.overall.reason,
    },
    criteria: structured.criteria.map((c) => ({
      name: c.name,
      score: clampScore(c.score, 100),
      justification: c.justification,
    })),
    strengthsDetailed: structured.strengths,
    improvementsDetailed: structured.improvements,
    questionsDetailed: structured.questions.map((q) => {
      const alignedRow = aligned.find((a) => a.number === q.number);
      return {
        ...q,
        candidateAnswer: alignedRow?.rawAnswer || q.answerSummary,
        score: Math.max(0, Math.min(10, Math.round(q.score * 10) / 10)),
      };
    }),
    nextSteps: structured.nextSteps,
    completedPracticeTasks: [],
    isShortInterview,
  };
}

/**
 * Deterministic, strictly transcript/resume/JD-grounded evaluation report builder.
 * Guarantees every candidate receives a complete report (strengths, areas to improve,
 * expected answers vs candidate answers, and scores) without inventing facts.
 */
export function buildDeterministicInterviewReport(
  input: EvaluateInterviewInput
): InterviewEvaluationReport {
  const aligned = buildAlignedQuestionRecords(input);
  const totalQ = Math.max(1, aligned.length);
  const answeredRows = aligned.filter((q) => !q.skipped);
  const answeredCount = answeredRows.length;
  const isShortInterview = answeredCount < 3;

  const jdSkills = (input.requiredSkills || []).filter(Boolean);
  const resumeSkills = (input.candidateResume?.skills || []).filter(Boolean);
  const resumeProjects = (input.candidateResume?.projects || []).map((p) => p.name).filter(Boolean);

  const perQEvaluations = aligned.map((row) => {
    if (row.skipped) {
      const expectedConcepts = jdSkills.slice(0, 3);
      return {
        row,
        score10: 0,
        matchedTerms: [] as string[],
        missingConcepts: expectedConcepts.length > 0 ? expectedConcepts : [row.topic],
        whatWentWell: 'N/A — question was skipped.',
        whatWasMissing: `No response was provided for Q${row.number} (${row.topic}), leaving this competency unverified.`,
        scoreReason: 'Scored 0/10 because the question was skipped or left unanswered.',
      };
    }

    const answerLower = row.rawAnswer.toLowerCase();
    const words = row.rawAnswer.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const candidateSkillPool = Array.from(new Set([...jdSkills, ...resumeSkills]));
    const matchedTerms = candidateSkillPool.filter((skill) =>
      answerLower.includes(skill.toLowerCase())
    );
    const hasExampleCue =
      /\b(built|implemented|designed|optimized|debugged|deployed|measured|reduced|improved|because|trade-?off|latency|index|cache|api|database|test|error)\b/i.test(
        row.rawAnswer
      );
    const hasMetricsCue = /\b(\d+%|\d+ms|\d+s|\d+x|second|minute|throughput|latency|p95)\b/i.test(
      row.rawAnswer
    );

    let score10 = 4.5;
    if (wordCount >= 12) score10 += 1.2;
    if (wordCount >= 30) score10 += 1.3;
    if (wordCount >= 60) score10 += 0.8;
    if (matchedTerms.length >= 1) score10 += 0.8;
    if (matchedTerms.length >= 2) score10 += 0.5;
    if (hasExampleCue) score10 += 0.6;
    if (hasMetricsCue) score10 += 0.4;
    if (wordCount < 8) score10 = Math.min(score10, 4.0);
    score10 = Math.max(1, Math.min(9.5, Math.round(score10 * 10) / 10));

    const missingConcepts = jdSkills
      .filter((sk) => !answerLower.includes(sk.toLowerCase()))
      .slice(0, 3);
    if (!hasMetricsCue && missingConcepts.length < 3) {
      missingConcepts.push('measurable outcomes');
    }
    if (!/\b(trade-?off|edge case|error|fallback|retry)\b/i.test(row.rawAnswer) && missingConcepts.length < 4) {
      missingConcepts.push('trade-offs & edge cases');
    }

    const whatWentWell =
      matchedTerms.length > 0
        ? `Candidate referenced ${matchedTerms.slice(0, 3).join(', ')} (${wordCount} words) while addressing ${row.topic}.`
        : `Candidate provided a ${wordCount}-word response addressing ${row.topic}.`;

    const whatWasMissing =
      wordCount < 20
        ? `Response was brief (${wordCount} words) and omitted concrete implementation steps, trade-offs, and measurable results.`
        : !hasMetricsCue
        ? `Could strengthen the answer with explicit metrics, edge cases, or deeper discussion of ${missingConcepts.slice(0, 2).join(' and ')}.`
        : `Could further connect architectural trade-offs to ${jdSkills[0] || input.roleTitle} constraints.`;

    return {
      row,
      score10,
      matchedTerms,
      missingConcepts,
      whatWentWell,
      whatWasMissing,
      scoreReason: `Scored ${score10}/10 based on response completeness (${wordCount} words) and technical alignment with ${row.topic}.`,
    };
  });

  const avgAnswered10 =
    answeredCount > 0
      ? perQEvaluations
          .filter((item) => !item.row.skipped)
          .reduce((sum, item) => sum + item.score10, 0) / answeredCount
      : 0;
  const completionRatio = answeredCount / totalQ;
  const overallScore = clampScore(avgAnswered10 * 10 * (0.45 + 0.55 * completionRatio), 100);
  const recommendation: 'Strong' | 'Good' | 'Needs improvement' =
    overallScore >= 78 && answeredCount >= 3
      ? 'Strong'
      : overallScore >= 55 && answeredCount >= 2
      ? 'Good'
      : 'Needs improvement';

  const techScore = clampScore(
    overallScore + (answeredRows.some((r) => jdSkills.some((s) => r.rawAnswer.toLowerCase().includes(s.toLowerCase()))) ? 3 : -4),
    100
  );
  const commScore = clampScore(
    overallScore + (answeredRows.some((r) => r.rawAnswer.trim().split(/\s+/).length >= 25) ? 4 : -5),
    100
  );
  const probScore = clampScore(
    overallScore + (answeredRows.some((r) => /\b(trade-?off|debug|isolate|optimize|constraint|error)\b/i.test(r.rawAnswer)) ? 3 : -3),
    100
  );
  const roleScore = clampScore(overallScore, 100);
  const depthScore = clampScore(
    overallScore + (answeredRows.some((r) => r.rawAnswer.trim().split(/\s+/).length >= 45) ? 2 : -6),
    100
  );

  const sortedByScoreDesc = [...perQEvaluations]
    .filter((item) => !item.row.skipped)
    .sort((a, b) => b.score10 - a.score10);
  const sortedByScoreAsc = [...perQEvaluations].sort((a, b) => a.score10 - b.score10);

  const strengthsTarget = isShortInterview ? 1 : Math.min(3, Math.max(1, sortedByScoreDesc.length));
  const strengths: Array<Record<string, unknown>> = [];
  for (let i = 0; i < strengthsTarget; i += 1) {
    const item = sortedByScoreDesc[i];
    if (!item) break;
    strengths.push({
      title: `Grounded response on ${item.row.topic}`,
      questionNumber: item.row.number,
      answerQuote: extractGroundedQuote(item.row.number, aligned),
      evidence: item.whatWentWell,
      whyItMatters: `Demonstrates direct relevance to ${item.matchedTerms[0] || item.row.topic} required for ${input.roleTitle} at ${input.companyName}.`,
      relatedSkill: item.matchedTerms[0] || item.row.topic,
    });
  }

  const impTarget = isShortInterview ? Math.min(2, sortedByScoreAsc.length) : Math.min(3, sortedByScoreAsc.length);
  const improvements: Array<Record<string, unknown>> = [];
  for (let i = 0; i < impTarget; i += 1) {
    const item = sortedByScoreAsc[i];
    if (!item) break;
    const skill = item.missingConcepts[0] || jdSkills[i % Math.max(1, jdSkills.length)] || item.row.topic;
    improvements.push({
      title: item.row.skipped
        ? `Unanswered ${item.row.topic} question`
        : `Deepen ${item.row.topic} implementation detail`,
      questionNumber: item.row.number,
      whatHappened: item.whatWasMissing,
      whyItMatters: `The ${input.roleTitle} JD expects clear command of ${skill} and production trade-offs.`,
      howToImprove: [
        `Structure answers around context, concrete technical design, trade-offs, and verified outcome.`,
        `Explicitly cover ${item.missingConcepts.slice(0, 2).join(' and ') || skill} when discussing ${item.row.topic}.`,
      ],
      practiceTask: resumeProjects[0]
        ? `Spend 20 minutes drafting a 90-second STAR & architecture walkthrough of "${resumeProjects[0]}" highlighting ${skill}.`
        : `Spend 20 minutes preparing one concise example applying ${skill} with measurable verification criteria.`,
      relatedSkill: skill,
    });
  }

  const questions = perQEvaluations.map((item) => {
    const { row, score10, scoreReason, whatWentWell, whatWasMissing, missingConcepts } = item;
    const projectHint = resumeProjects[0]
      ? `Connect your answer to "${resumeProjects[0]}" from your resume.`
      : `Prepare a concrete example from a project using ${jdSkills[0] || row.topic}.`;
    return {
      number: row.number,
      question: row.question,
      topic: row.topic,
      source: row.suggestedSource,
      answerSummary: row.skipped
        ? 'Candidate skipped this question.'
        : truncateWords(row.rawAnswer, 35, 300),
      answerQuote: row.skipped ? '' : truncateWords(row.rawAnswer, 20, 220),
      score: score10,
      scoreReason,
      whatWentWell,
      whatWasMissing,
      missingConcepts,
      betterAnswerOutline: [
        `Directly address the core ${row.topic} requirement in 1 crisp opening sentence.`,
        `Explain specific implementation choices, edge cases, and failure handling (${missingConcepts.slice(0, 2).join(', ') || row.topic}).`,
        projectHint,
      ],
      followUpTip: `Be ready to justify why you chose this approach over an alternative and how you measured its impact.`,
    };
  });

  const rawReport = {
    overall: {
      score: overallScore,
      recommendation,
      reason: isShortInterview
        ? `Short interview: candidate answered ${answeredCount} of ${totalQ} questions for ${input.roleTitle} at ${input.companyName}. Deeper coverage across all role questions is needed to reach full hiring confidence.`
        : `Candidate answered ${answeredCount} of ${totalQ} questions for ${input.roleTitle} at ${input.companyName}, achieving ${overallScore}/100 overall. Responses showed alignment on core stack concepts with opportunities to add deeper production trade-offs and metrics.`,
    },
    criteria: [
      {
        name: 'Technical knowledge',
        score: techScore,
        justification: `Evaluated from technical terminology and system details shared across ${answeredCount} answered question(s).`,
      },
      {
        name: 'Communication',
        score: commScore,
        justification: `Measured by response clarity, structure, and completeness across ${totalQ} interview prompts.`,
      },
      {
        name: 'Problem solving',
        score: probScore,
        justification: `Assessed from diagnostic reasoning, error handling, and trade-off discussion in candidate answers.`,
      },
      {
        name: 'Role fit',
        score: roleScore,
        justification: `Compared against ${input.roleTitle} JD skills (${jdSkills.slice(0, 4).join(', ') || 'core engineering'}) and experience requirements.`,
      },
      {
        name: 'Examples and depth',
        score: depthScore,
        justification: `Evaluated from specificity of project examples and concrete outcomes cited in responses.`,
      },
    ],
    strengths,
    improvements,
    questions,
    nextSteps: [
      `Review ${input.roleTitle} priority skills (${jdSkills.slice(0, 4).join(', ') || 'core stack'}) and prepare specific trade-offs for each.`,
      'Rehearse 2-minute STAR answers with measurable before/after results from your real projects.',
      'Practice addressing edge cases, error paths, and testing strategies proactively in every answer.',
    ],
  };

  const normalized = normalizeStructuredReport(rawReport, aligned, input);
  const parsed = StructuredInterviewReportSchema.parse(normalized);
  return mapStructuredToEvaluationReport(parsed, input, aligned, isShortInterview);
}

export async function evaluateInterviewWithGemini(params: {
  ai: GoogleGenAI | null;
  generateWithRetryAndFallback: GenerateFn;
  input: EvaluateInterviewInput;
}): Promise<InterviewEvaluationReport> {
  const { ai, generateWithRetryAndFallback, input } = params;
  const aligned = buildAlignedQuestionRecords(input);
  const questionsAskedCount = Math.max(1, aligned.length);
  const answeredRows = aligned.filter((q) => !q.skipped);
  const answeredCount = answeredRows.length;
  const isShortInterview = answeredCount < 3;

  if (!ai) {
    return buildDeterministicInterviewReport(input);
  }

  const candidateAnswersForValidation = aligned.map((q) => ({
    questionNumber: q.number,
    text: q.rawAnswer,
    skipped: q.skipped,
  }));

  const normalizedTranscriptForPrompt = aligned.map((q) => ({
    questionNumber: q.number,
    question: q.question,
    topic: q.topic,
    sourceHint: q.suggestedSource,
    skipped: q.skipped,
    candidateResponses: q.answers.map((a) => ({
      text: a.text || '[Skipped]',
      durationSeconds: a.durationSeconds ?? null,
      via: a.via || 'text',
      skipped: Boolean(a.skipped),
    })),
  }));

  const candidateResumePayload = input.candidateResume || null;
  const jdPayload = {
    companyName: input.companyName,
    roleTitle: input.roleTitle,
    mode: input.mode,
    requiredSkills: input.requiredSkills || [],
    jdSummary: input.jdSummary || '',
    responsibilities: input.responsibilities || [],
  };

  let lastErrors: string[] = [];

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const retryNote =
      attempt > 1 && lastErrors.length > 0
        ? `\n\nPREVIOUS OUTPUT FAILED VALIDATION ON THESE RULES — FIX EVERY ONE:\n${lastErrors
            .map((e, i) => `${i + 1}. ${e}`)
            .join('\n')}\n`
        : '';

    const prompt = `You are a strict, evidence-based technical & hiring interview evaluator for Vantage ATS.
Evaluate this ${input.mode} interview for "${input.roleTitle}" at ${input.companyName}.

CRITICAL TRUTH & GROUNDING RULES (NEVER BREAK):
- Every claim, project, skill, or metric MUST come strictly from the candidate's real transcript, parsed resume, or the role's JD below. NEVER invent projects, numbers, employers, tools, or quotes.
- Never include empty praise such as "good communication", "great job", "needs more practice", "improve technical skills", or "work harder".
- Use normal crisp sentences (max 3 sentences per paragraph).
${
  isShortInterview
    ? `- SHORT INTERVIEW RULE: Only ${answeredCount} of ${questionsAskedCount} questions were answered (${questionsAskedCount - answeredCount} skipped/unanswered). Explicitly state this short/incomplete interview in overall.reason, keep strengths to 1-2 honest items grounded in answered questions (or honest completion note if 0 answered), keep improvements to 1-2 concrete items, and STILL evaluate all ${questionsAskedCount} questions in "questions" (stating plainly which ones were skipped).`
    : `- FULL INTERVIEW RULE: Provide 3 to 5 strengths and 3 to 5 improvements ordered by hiring impact.`
}

REQUIRED STRUCTURE:
1. "overall":
   - "score": 0 to 100 integer
   - "recommendation": strictly one of "Strong", "Good", or "Needs improvement"
   - "reason": exactly 2 crisp sentences explaining the score and decision from real evidence.
2. "criteria": EXACTLY these 5 entries, in any order, each with 0-100 score and 2-sentence justification:
   ${CRITERION_NAMES.map((n) => `"${n}"`).join(', ')}
3. "strengths" (${isShortInterview ? '1 to 2' : '3 to 5'} unique items):
   - Each MUST set "questionNumber" (1..${questionsAskedCount}) and "answerQuote" (<= 18 words copied or closely paraphrased from what the candidate actually said in that question's answer — do NOT invent words!).
   - "evidence": specifically what they did well in that answer.
   - "whyItMatters": how it directly supports a requirement in the JD.
   - "relatedSkill": specific skill or competency name.
4. "improvements" (${isShortInterview ? '1 to 2' : '3 to 5'} unique items ordered by impact):
   - Set "questionNumber" (1..${questionsAskedCount}).
   - "whatHappened": what was asked and what was missing/vague/skipped.
   - "whyItMatters": why this matters for the ${input.roleTitle} role at ${input.companyName}.
   - "howToImprove": 2-3 concrete, actionable steps.
   - "practiceTask": 1 specific <30 minute exercise tied to a real project/skill in the candidate's resume or the JD.
5. "questions" (MUST include ALL ${questionsAskedCount} questions numbered 1..${questionsAskedCount}):
   - "source": MUST start with either "From your resume: ..." or "From the role: ...".
   - "answerSummary": 1-2 honest sentences describing what the candidate answered (if skipped or empty, say plainly "Candidate skipped this question.").
   - "answerQuote": <= 18 word actual quote from candidate's response (or "" if skipped).
   - "score": 0 to 10.
   - "scoreReason": 1 concise sentence justifying the 0-10 score.
   - "whatWentWell": max 2-3 sentences grounded in the answer (or "N/A — skipped.").
   - "whatWasMissing": max 2-3 sentences stating what was expected vs missing.
   - "missingConcepts": list of specific technical or behavioral concepts expected for this question that were omitted.
   - "betterAnswerOutline": 3-4 concise bullet points outlining what was expected / ideal stronger answer built ONLY from the candidate's real resume projects + JD skill.
   - "followUpTip": 1 specific tip for answering follow-ups on this topic.
6. "nextSteps": 3 to 5 prioritized, concrete preparation actions before the next interview round.
${retryNote}
Job Description:
${JSON.stringify(jdPayload)}

Parsed Candidate Resume:
${JSON.stringify(candidateResumePayload)}

Total Duration: ${Math.max(0, Math.round(input.timeTakenSeconds || 0))} seconds
Questions & Candidate Answers (with durationSeconds & via):
${JSON.stringify(normalizedTranscriptForPrompt)}`;

    try {
      const response = await generateWithRetryAndFallback(ai, (model) => ({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Return strict JSON only matching the schema. Include every required property in full. Zero fabricated facts, zero ungrounded quotes, zero empty praise.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: ['overall', 'criteria', 'strengths', 'improvements', 'questions', 'nextSteps'],
            properties: {
              overall: {
                type: Type.OBJECT,
                required: ['score', 'recommendation', 'reason'],
                properties: {
                  score: { type: Type.INTEGER },
                  recommendation: {
                    type: Type.STRING,
                    enum: ['Strong', 'Good', 'Needs improvement'],
                  },
                  reason: { type: Type.STRING },
                },
              },
              criteria: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['name', 'score', 'justification'],
                  properties: {
                    name: {
                      type: Type.STRING,
                      enum: [...CRITERION_NAMES],
                    },
                    score: { type: Type.INTEGER },
                    justification: { type: Type.STRING },
                  },
                },
              },
              strengths: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'title',
                    'questionNumber',
                    'answerQuote',
                    'evidence',
                    'whyItMatters',
                    'relatedSkill',
                  ],
                  properties: {
                    title: { type: Type.STRING },
                    questionNumber: { type: Type.INTEGER },
                    answerQuote: { type: Type.STRING },
                    evidence: { type: Type.STRING },
                    whyItMatters: { type: Type.STRING },
                    relatedSkill: { type: Type.STRING },
                  },
                },
              },
              improvements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'title',
                    'questionNumber',
                    'whatHappened',
                    'whyItMatters',
                    'howToImprove',
                    'practiceTask',
                    'relatedSkill',
                  ],
                  properties: {
                    title: { type: Type.STRING },
                    questionNumber: { type: Type.INTEGER },
                    whatHappened: { type: Type.STRING },
                    whyItMatters: { type: Type.STRING },
                    howToImprove: { type: Type.ARRAY, items: { type: Type.STRING } },
                    practiceTask: { type: Type.STRING },
                    relatedSkill: { type: Type.STRING },
                  },
                },
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'number',
                    'question',
                    'topic',
                    'source',
                    'answerSummary',
                    'answerQuote',
                    'score',
                    'scoreReason',
                    'whatWentWell',
                    'whatWasMissing',
                    'missingConcepts',
                    'betterAnswerOutline',
                    'followUpTip',
                  ],
                  properties: {
                    number: { type: Type.INTEGER },
                    question: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    source: { type: Type.STRING },
                    answerSummary: { type: Type.STRING },
                    answerQuote: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    scoreReason: { type: Type.STRING },
                    whatWentWell: { type: Type.STRING },
                    whatWasMissing: { type: Type.STRING },
                    missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    betterAnswerOutline: { type: Type.ARRAY, items: { type: Type.STRING } },
                    followUpTip: { type: Type.STRING },
                  },
                },
              },
              nextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      }));

      let rawJson: unknown;
      try {
        rawJson = JSON.parse((response.text ?? '{}').trim());
      } catch {
        lastErrors = ['Model did not return valid JSON.'];
        continue;
      }

      if (!rawJson || typeof rawJson !== 'object') {
        lastErrors = ['Model response JSON must be an object.'];
        continue;
      }

      const normalized = normalizeStructuredReport(
        rawJson as Record<string, unknown>,
        aligned,
        input
      );

      const zodResult = StructuredInterviewReportSchema.safeParse(normalized);
      if (!zodResult.success) {
        lastErrors = zodResult.error.issues.map(
          (issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`
        );
        continue;
      }

      const qualityResult = validateInterviewReportQuality(zodResult.data, {
        questionsAskedCount,
        answeredCount,
        candidateAnswers: candidateAnswersForValidation,
      });

      if (!qualityResult.ok) {
        lastErrors = qualityResult.errors;
        continue;
      }

      return mapStructuredToEvaluationReport(
        zodResult.data,
        input,
        aligned,
        isShortInterview
      );
    } catch (err) {
      lastErrors = [err instanceof Error ? err.message : 'Upstream Gemini error'];
    }
  }

  // Fallback to deterministic transcript/resume/JD-grounded evaluation so every candidate gets a report
  return buildDeterministicInterviewReport(input);
}
