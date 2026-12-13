import { z } from 'zod';

export const CRITERION_NAMES = [
  'Technical knowledge',
  'Communication',
  'Problem solving',
  'Role fit',
  'Examples and depth',
] as const;

export const CriterionSchema = z.object({
  name: z.enum(CRITERION_NAMES),
  score: z.number().min(0).max(100),
  justification: z.string().trim().min(15).max(600),
});

export const StrengthItemSchema = z.object({
  title: z.string().trim().min(4).max(140),
  questionNumber: z.number().int().min(1),
  answerQuote: z.string().trim().min(3).max(240),
  evidence: z.string().trim().min(15).max(600),
  whyItMatters: z.string().trim().min(12).max(450),
  relatedSkill: z.string().trim().min(2).max(100),
});

export const ImprovementItemSchema = z.object({
  title: z.string().trim().min(4).max(140),
  questionNumber: z.number().int().min(1),
  whatHappened: z.string().trim().min(15).max(600),
  whyItMatters: z.string().trim().min(12).max(450),
  howToImprove: z.array(z.string().trim().min(8).max(320)).min(2).max(4),
  practiceTask: z.string().trim().min(15).max(450),
  relatedSkill: z.string().trim().min(2).max(100),
});

export const QuestionFeedbackItemSchema = z.object({
  number: z.number().int().min(1),
  question: z.string().trim().min(5).max(550),
  topic: z.string().trim().min(2).max(120),
  source: z.string().trim().min(5).max(240),
  answerSummary: z.string().trim().min(8).max(600),
  answerQuote: z.string().trim().max(260),
  score: z.number().min(0).max(10),
  scoreReason: z.string().trim().min(8).max(420),
  whatWentWell: z.string().trim().min(4).max(550),
  whatWasMissing: z.string().trim().min(4).max(550),
  missingConcepts: z.array(z.string().trim().min(2).max(120)).max(8),
  betterAnswerOutline: z.array(z.string().trim().min(6).max(320)).min(2).max(4),
  followUpTip: z.string().trim().min(8).max(420),
});

export const StructuredInterviewReportSchema = z.object({
  overall: z.object({
    score: z.number().min(0).max(100),
    recommendation: z.enum(['Strong', 'Good', 'Needs improvement']),
    reason: z.string().trim().min(20).max(600),
  }),
  criteria: z.array(CriterionSchema).length(5),
  strengths: z.array(StrengthItemSchema).min(1).max(5),
  improvements: z.array(ImprovementItemSchema).min(1).max(5),
  questions: z.array(QuestionFeedbackItemSchema).min(1),
  nextSteps: z.array(z.string().trim().min(10).max(320)).min(3).max(5),
});

export type StructuredInterviewReport = z.infer<typeof StructuredInterviewReportSchema>;

export interface EvaluationTranscriptTurnInput {
  speaker: 'AI' | 'Candidate';
  text: string;
  durationSeconds?: number;
  via?: 'voice' | 'text';
  skipped?: boolean;
  questionNumber?: number;
}

export interface ReportValidationContext {
  questionsAskedCount: number;
  answeredCount: number;
  candidateAnswers: Array<{
    questionNumber: number;
    text: string;
    skipped?: boolean;
  }>;
}

const BANNED_GENERIC_PATTERNS: RegExp[] = [
  /\bgood communication\b/i,
  /\bgreat job\b/i,
  /\bneeds more practice\b/i,
  /\bimprove technical skills\b/i,
  /\bwork harder\b/i,
  /\bkeep practicing\b/i,
];

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/['"`“”‘’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(value: string): number {
  const cleaned = value.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function countSentences(value: string): number {
  const sanitized = value
    .trim()
    // Protect common abbreviations, tech names, decimals, and numbered list prefixes
    .replace(/\b(e\.g|i\.e|etc|vs|Dr|Mr|Ms|Mrs|Prof|Inc|Ltd)\./gi, '$1<dot>')
    .replace(/\b(Node|Next|React|Vue|Angular|Express|Nest|Three|Chart|Socket|D3)\.js\b/gi, '$1<dot>js')
    .replace(/(\d)\.(\d)/g, '$1<dot>$2')
    .replace(/(^|\s)(\d{1,2})\.\s+/g, '$1$2<dot> ');

  const parts = sanitized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/<dot>/g, '.').trim())
    .filter(Boolean);
  return parts.length;
}

/**
 * Verifies that `quote` matches or closely paraphrases words present in the candidate's
 * actual spoken/typed answer for the referenced question (or across all candidate answers
 * if question alignment drifted slightly).
 */
function quoteMatchesCandidateTranscript(
  quote: string,
  questionNumber: number,
  candidateAnswers: ReportValidationContext['candidateAnswers'],
): boolean {
  const normQuote = normalizeForMatch(quote);
  if (!normQuote) return false;

  const targetAnswer = candidateAnswers.find((a) => a.questionNumber === questionNumber && !a.skipped);
  const allNonSkipped = candidateAnswers.filter((a) => !a.skipped).map((a) => a.text).join(' ');
  const poolText = normalizeForMatch(targetAnswer?.text || allNonSkipped);
  if (!poolText) return true; // All questions skipped -> allow factual completion/skip note

  if (poolText.includes(normQuote)) return true;

  // Also check against all non-skipped answers combined in case question index drifted
  const fullPoolText = normalizeForMatch(allNonSkipped);
  if (fullPoolText.includes(normQuote)) return true;

  const quoteWords = normQuote.split(' ').filter((w) => w.length > 2);
  if (quoteWords.length === 0) {
    return fullPoolText.includes(normQuote) || poolText.includes(normQuote);
  }
  const poolSet = new Set((fullPoolText || poolText).split(' '));
  let matched = 0;
  for (const w of quoteWords) {
    if (poolSet.has(w)) matched += 1;
  }
  return matched / quoteWords.length >= 0.55;
}

export function validateInterviewReportQuality(
  report: StructuredInterviewReport,
  ctx: ReportValidationContext,
): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const maxQ = Math.max(1, ctx.questionsAskedCount);
  const isShortInterview = ctx.answeredCount < 3;

  // 1. Verify all 5 criteria names appear once each
  const seenCriteria = new Set<string>();
  for (const c of report.criteria) {
    if (seenCriteria.has(c.name)) {
      errors.push(`Duplicate criterion "${c.name}".`);
    }
    seenCriteria.add(c.name);
    if (countSentences(c.justification) > 3) {
      errors.push(`Criterion "${c.name}" justification exceeds 3 sentences.`);
    }
  }
  for (const expected of CRITERION_NAMES) {
    if (!seenCriteria.has(expected)) {
      errors.push(`Missing criterion "${expected}".`);
    }
  }

  // 2. Short interview rules (< 3 answered questions)
  if (isShortInterview) {
    const reasonNorm = report.overall.reason.toLowerCase();
    const mentionsShort =
      /short|fewer|only\s+\d+|limited|skipped|incomplete|one\s+question|two\s+question/.test(reasonNorm);
    if (!mentionsShort) {
      errors.push(
        `Overall reason must explicitly note that this was a short interview (${ctx.answeredCount} answered out of ${ctx.questionsAskedCount}).`,
      );
    }
    if (report.strengths.length > 2) {
      errors.push(
        `Short interview with ${ctx.answeredCount} answered questions must have 1-2 strengths, got ${report.strengths.length}.`,
      );
    }
    if (report.improvements.length > 2) {
      errors.push(
        `Short interview with ${ctx.answeredCount} answered questions must have 1-2 improvements, got ${report.improvements.length}.`,
      );
    }
  } else {
    if (report.strengths.length < 3) {
      errors.push(`Full interview requires 3-5 strengths, got ${report.strengths.length}.`);
    }
    if (report.improvements.length < 3) {
      errors.push(`Full interview requires 3-5 improvements, got ${report.improvements.length}.`);
    }
  }

  // 3. Strengths quality gate
  const seenStrengthTitles = new Set<string>();
  report.strengths.forEach((s, idx) => {
    const titleKey = normalizeForMatch(s.title);
    if (seenStrengthTitles.has(titleKey)) {
      errors.push(`Duplicate strength title "${s.title}".`);
    }
    seenStrengthTitles.add(titleKey);

    if (s.questionNumber < 1 || s.questionNumber > maxQ) {
      errors.push(`Strength #${idx + 1} references invalid questionNumber ${s.questionNumber} (valid 1..${maxQ}).`);
    }

    if (countWords(s.answerQuote) > 20) {
      errors.push(`Strength #${idx + 1} answerQuote exceeds 20 words.`);
    }

    if (ctx.answeredCount > 0 && !quoteMatchesCandidateTranscript(s.answerQuote, s.questionNumber, ctx.candidateAnswers)) {
      errors.push(
        `Strength #${idx + 1} answerQuote "${s.answerQuote}" is not grounded in the candidate's real transcript for Q${s.questionNumber}.`,
      );
    }

    for (const pattern of BANNED_GENERIC_PATTERNS) {
      if (pattern.test(s.title) || pattern.test(s.evidence)) {
        errors.push(`Strength #${idx + 1} uses banned generic phrasing matching ${pattern}.`);
      }
    }
  });

  // 4. Improvements quality gate
  const seenImpTitles = new Set<string>();
  report.improvements.forEach((imp, idx) => {
    const titleKey = normalizeForMatch(imp.title);
    if (seenImpTitles.has(titleKey)) {
      errors.push(`Duplicate improvement title "${imp.title}".`);
    }
    seenImpTitles.add(titleKey);

    if (imp.questionNumber < 1 || imp.questionNumber > maxQ) {
      errors.push(
        `Improvement #${idx + 1} references invalid questionNumber ${imp.questionNumber} (valid 1..${maxQ}).`,
      );
    }

    for (const pattern of BANNED_GENERIC_PATTERNS) {
      if (pattern.test(imp.title) || pattern.test(imp.whatHappened)) {
        errors.push(`Improvement #${idx + 1} uses banned generic phrasing matching ${pattern}.`);
      }
    }
  });

  // 5. Per-question coverage & formatting rules
  if (report.questions.length < ctx.questionsAskedCount) {
    errors.push(
      `Per-question feedback covered ${report.questions.length} of ${ctx.questionsAskedCount} questions asked; every asked question must be included.`,
    );
  }
  const seenQNums = new Set<number>();
  for (const q of report.questions) {
    if (seenQNums.has(q.number)) {
      errors.push(`Duplicate question feedback entry for Q${q.number}.`);
    }
    seenQNums.add(q.number);
    if (q.number < 1 || q.number > maxQ) {
      errors.push(`Question feedback references invalid question number ${q.number}.`);
    }
    const srcLower = q.source.toLowerCase();
    if (!srcLower.startsWith('from your resume:') && !srcLower.startsWith('from the role:')) {
      errors.push(`Q${q.number} source must start with "From your resume:" or "From the role:", got "${q.source}".`);
    }
    if (countSentences(q.whatWentWell) > 3) {
      errors.push(`Q${q.number} whatWentWell exceeds 3 sentences.`);
    }
    if (countSentences(q.whatWasMissing) > 3) {
      errors.push(`Q${q.number} whatWasMissing exceeds 3 sentences.`);
    }
    if (q.answerQuote && countWords(q.answerQuote) > 25) {
      errors.push(`Q${q.number} answerQuote is too long (> 25 words).`);
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
