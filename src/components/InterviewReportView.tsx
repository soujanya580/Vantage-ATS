'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  Lightbulb,
  ListChecks,
  MessageSquare,
  Quote,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { InterviewRecord } from '../types/ats';
import { downloadInterviewReportPdf } from '../lib/pdfExport';
import { TsitWordmarkTile } from './CompanyLogo';

interface InterviewReportViewProps {
  interview: InterviewRecord;
  localVideoUrl?: string | null;
  readOnly?: boolean;
  onTogglePracticeTask?: (interviewId: string, taskIndex: number) => void;
}

interface InterviewReportErrorCardProps {
  interview?: InterviewRecord | null;
  errorMessage: string;
  onRetry?: () => void;
  retrying?: boolean;
}

export function InterviewReportSkeleton({
  companyName,
  roleTitle,
}: {
  companyName?: string;
  roleTitle?: string;
}) {
  return (
    <div
      className="bg-[#111824] border border-[#222d40] rounded-2xl p-6 space-y-6"
      aria-busy="true"
      aria-label="Generating detailed interview evaluation report"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#222d40] pb-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#182132] border-2 border-[#14b8a6]/30 animate-pulse shrink-0" />
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="w-4 h-4 text-[#14b8a6] animate-pulse" />
              <span>
                Generating detailed evidence-based report
                {companyName && roleTitle ? ` for ${companyName} — ${roleTitle}` : '...'}
              </span>
            </div>
            <p className="text-xs text-[#94a3b8]">
              Reviewing your full transcript, response timings, resume, and role requirements. Never inventing details.
            </p>
          </div>
        </div>
        <div className="h-9 w-44 rounded-lg bg-[#182132] animate-pulse shrink-0" />
      </div>

      {/* Criteria skeletons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="bg-[#0b0f17]/80 border border-[#222d40] rounded-xl p-4 space-y-2.5 animate-pulse"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-36 bg-[#182132] rounded" />
              <div className="h-3.5 w-14 bg-[#182132] rounded" />
            </div>
            <div className="h-2 w-full bg-[#182132] rounded-full" />
            <div className="h-3 w-11/12 bg-[#182132] rounded" />
            <div className="h-3 w-3/4 bg-[#182132] rounded" />
          </div>
        ))}
      </div>

      {/* Strengths & improvements skeletons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[1, 2].map((col) => (
          <div
            key={col}
            className="bg-[#0b0f17]/70 border border-[#222d40] rounded-xl p-4 space-y-3 animate-pulse"
          >
            <div className="h-4 w-40 bg-[#182132] rounded" />
            <div className="h-24 w-full bg-[#182132] rounded-lg" />
            <div className="h-24 w-full bg-[#182132] rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function InterviewReportErrorCard({
  interview,
  errorMessage,
  onRetry,
  retrying = false,
}: InterviewReportErrorCardProps) {
  return (
    <div className="bg-[#111824] border border-amber-500/40 rounded-2xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">
              Could not generate interview report yet
              {interview ? ` — ${interview.companyName} (${interview.roleTitle})` : ''}
            </h3>
            <p className="text-xs text-amber-200 leading-relaxed">{errorMessage}</p>
            <p className="text-xs text-[#94a3b8] leading-relaxed">
              Your complete interview transcript has been saved safely. Retry below to generate your evidence-based report from the saved transcript.
            </p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-xs font-semibold text-[#042f2e] flex items-center gap-2 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Retrying evaluation...' : 'Retry Generate Report'}
          </button>
        )}
      </div>
    </div>
  );
}

function ScoreRing({
  score,
  recommendation,
}: {
  score: number;
  recommendation: 'Strong' | 'Good' | 'Needs improvement';
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    recommendation === 'Strong'
      ? '#10b981'
      : recommendation === 'Good'
      ? '#14b8a6'
      : '#f59e0b';

  return (
    <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#1e293b"
          strokeWidth="6"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold font-mono tabular-nums text-white leading-none">
          {clamped}
        </span>
        <span className="text-[10px] font-mono text-[#94a3b8] mt-0.5">/100</span>
      </div>
    </div>
  );
}

function barColor(score: number): string {
  if (score >= 80) return 'bg-emerald-400';
  if (score >= 60) return 'bg-[#14b8a6]';
  return 'bg-amber-400';
}

function questionScoreTone(score10: number): string {
  if (score10 >= 8) return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
  if (score10 >= 6) return 'text-[#5eead4] bg-[#14b8a6]/15 border-[#14b8a6]/40';
  return 'text-amber-300 bg-amber-500/15 border-amber-500/40';
}

export function InterviewReportView({
  interview,
  localVideoUrl,
  readOnly = false,
  onTogglePracticeTask,
}: InterviewReportViewProps) {
  const report = interview.report;
  const [expandedQuestions, setExpandedQuestions] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    const total = report?.questionsDetailed?.length || report?.perQuestionFeedback?.length || 8;
    for (let i = 1; i <= total; i += 1) {
      initial[i] = true;
    }
    return initial;
  });

  if (!report) {
    return (
      <div className="bg-[#111824] border border-[#222d40] rounded-2xl p-6 text-sm text-[#94a3b8]">
        No evaluation report generated yet for this interview.
      </div>
    );
  }

  const mins = Math.floor(report.timeTakenSeconds / 60);
  const secs = report.timeTakenSeconds % 60;
  const overallScore = report.overall?.score ?? report.overallScore;
  const recommendation = report.overall?.recommendation ?? report.recommendation;
  const overallReason = report.overall?.reason;

  const badgeTone =
    recommendation === 'Strong'
      ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40'
      : recommendation === 'Good'
      ? 'text-[#14b8a6] bg-[#14b8a6]/15 border-[#14b8a6]/40'
      : 'text-amber-300 bg-amber-500/15 border-amber-500/40';

  const criteriaList =
    report.criteria && report.criteria.length > 0
      ? report.criteria
      : [
          {
            name: 'Technical knowledge' as const,
            score: report.technicalKnowledge,
            justification: 'Evaluated from technical depth and domain concepts across answered questions.',
          },
          {
            name: 'Communication' as const,
            score: report.communication,
            justification: 'Evaluated from clarity, structure, and conciseness of responses.',
          },
          {
            name: 'Problem solving' as const,
            score: report.problemSolving,
            justification: 'Evaluated from trade-offs, debugging approach, and reasoning steps.',
          },
          {
            name: 'Role fit' as const,
            score: report.roleFit,
            justification: `Evaluated against core requirements for ${interview.roleTitle}.`,
          },
        ];

  const hasDetailedStrengths = Boolean(report.strengthsDetailed && report.strengthsDetailed.length > 0);
  const hasDetailedImprovements = Boolean(
    report.improvementsDetailed && report.improvementsDetailed.length > 0
  );
  const hasDetailedQuestions = Boolean(report.questionsDetailed && report.questionsDetailed.length > 0);
  const completedTasks = report.completedPracticeTasks || [];

  const toggleQuestion = (num: number) => {
    setExpandedQuestions((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  const setAllQuestionsExpanded = (open: boolean) => {
    const next: Record<number, boolean> = {};
    const total = report.questionsDetailed?.length || report.perQuestionFeedback.length;
    for (let i = 1; i <= total; i += 1) {
      next[i] = open;
    }
    setExpandedQuestions(next);
  };

  return (
    <div className="bg-[#111824] border border-[#222d40] rounded-2xl p-6 space-y-7">
      {/* Header + Overall Score Ring */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 border-b border-[#222d40] pb-6">
        <div className="flex items-start sm:items-center gap-4">
          <ScoreRing score={overallScore} recommendation={recommendation} />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <TsitWordmarkTile size="sm" />
              <h3 className="text-lg font-bold text-white">
                {interview.companyName} — {interview.roleTitle}
              </h3>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${badgeTone}`}>
                {recommendation}
              </span>
              {report.isShortInterview && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-200">
                  Short Interview · Limited Evidence
                </span>
              )}
            </div>
            {overallReason && (
              <p className="text-xs text-slate-200 leading-relaxed max-w-2xl">
                {overallReason}
              </p>
            )}
            <p className="text-xs text-[#94a3b8] flex flex-wrap items-center gap-3">
              <span>Mode: {interview.mode}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#14b8a6]" /> Time taken: {mins}m {secs}s
              </span>
              <span>·</span>
              <span className="tabular-nums">Questions answered: {report.questionsAnswered}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {localVideoUrl && (
            <a
              href={localVideoUrl}
              download={`${interview.companyName.replace(/\s+/g, '_')}_Recording.webm`}
              className="px-3.5 py-2 rounded-lg bg-[#182132] border border-[#222d40] text-xs font-semibold text-white cursor-pointer"
            >
              Download Video
            </a>
          )}
          <button
            type="button"
            onClick={() => downloadInterviewReportPdf(interview)}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-xs font-semibold text-[#042f2e] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download interview report as PDF
          </button>
        </div>
      </div>

      {/* Criteria Score Bars */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-[#14b8a6]" />
            Evaluation Criteria
          </h4>
          <span className="text-[11px] text-[#94a3b8] font-mono tabular-nums">
            Overall: {overallScore}/100
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {criteriaList.map((criterion) => (
            <div
              key={criterion.name}
              className="bg-[#0b0f17]/80 border border-[#222d40] rounded-xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">{criterion.name}</span>
                <span className="font-mono tabular-nums font-bold text-[#14b8a6]">
                  {criterion.score}/100
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#182132] overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor(criterion.score)}`}
                  style={{ width: `${Math.max(4, Math.min(100, criterion.score))}%` }}
                />
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">{criterion.justification}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Strengths */}
      <div className="space-y-3">
        <h4 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Evidence-Backed Strengths
        </h4>
        {hasDetailedStrengths ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {report.strengthsDetailed!.map((s, idx) => (
              <div
                key={`${s.title}-${idx}`}
                className="bg-[#0b0f17]/80 border border-[#222d40] rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#14b8a6] shrink-0" />
                    <span className="font-bold text-white text-sm">{s.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#182132] border border-[#222d40] font-mono tabular-nums text-[11px] font-semibold text-[#5eead4]">
                      Q{s.questionNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-medium">
                      {s.relatedSkill}
                    </span>
                  </div>
                </div>

                {s.answerQuote && (
                  <blockquote className="border-l-2 border-[#14b8a6]/60 bg-[#111824] rounded-r-lg px-3 py-2 text-slate-200 italic flex items-start gap-2">
                    <Quote className="w-3.5 h-3.5 text-[#14b8a6] shrink-0 mt-0.5" />
                    <span>&ldquo;{s.answerQuote}&rdquo;</span>
                  </blockquote>
                )}

                <p className="text-slate-200 leading-relaxed">
                  <span className="font-semibold text-white">Evidence: </span>
                  {s.evidence}
                </p>
                <p className="text-[#94a3b8] leading-relaxed">
                  <span className="font-semibold text-emerald-300">Why it matters: </span>
                  {s.whyItMatters}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#0b0f17]/70 border border-[#222d40] rounded-xl p-4 text-xs">
            <ul className="space-y-1.5 text-slate-200 list-disc list-inside">
              {report.strengths.map((s, i) => (
                <li key={i} className="leading-relaxed">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Areas to Improve (ordered by impact, with concrete steps and practice task) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Areas to Improve &amp; Practice Plan
          </h4>
          {readOnly && (
            <span className="text-[11px] text-[#94a3b8]">
              Practice checklist status is read-only
            </span>
          )}
        </div>

        {hasDetailedImprovements ? (
          <div className="space-y-4">
            {report.improvementsDetailed!.map((imp, idx) => {
              const isDone = completedTasks.includes(idx);
              return (
                <div
                  key={`${imp.title}-${idx}`}
                  className="bg-[#0b0f17]/80 border border-[#222d40] rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono tabular-nums font-bold flex items-center justify-center text-[11px]">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-white text-sm">{imp.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#182132] border border-[#222d40] font-mono tabular-nums text-[11px] font-semibold text-[#5eead4]">
                        Q{imp.questionNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 font-medium">
                        {imp.relatedSkill}
                      </span>
                    </div>
                  </div>

                  <p className="text-slate-200 leading-relaxed">
                    <span className="font-semibold text-white">What happened: </span>
                    {imp.whatHappened}
                  </p>
                  <p className="text-[#94a3b8] leading-relaxed">
                    <span className="font-semibold text-amber-300">Why it matters: </span>
                    {imp.whyItMatters}
                  </p>

                  {imp.howToImprove.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-[#14b8a6]" />
                        How to improve
                      </div>
                      <ul className="space-y-1 text-slate-200 list-disc list-inside pl-1">
                        {imp.howToImprove.map((step, sIdx) => (
                          <li key={sIdx} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div
                    className={`rounded-lg border px-3.5 py-2.5 flex items-start gap-3 ${
                      isDone
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-[#111824] border-[#222d40]'
                    }`}
                  >
                    {!readOnly && onTogglePracticeTask ? (
                      <label className="flex items-start gap-2.5 cursor-pointer select-none w-full">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => onTogglePracticeTask(interview.id, idx)}
                          className="mt-0.5 rounded border-[#222d40] bg-[#182132] text-[#14b8a6] cursor-pointer"
                        />
                        <div className="space-y-0.5 flex-1">
                          <span className="font-semibold text-[#5eead4] block">
                            Practice task {isDone ? '· Completed' : ''}
                          </span>
                          <span
                            className={`leading-relaxed block ${
                              isDone ? 'text-slate-300 line-through' : 'text-slate-200'
                            }`}
                          >
                            {imp.practiceTask}
                          </span>
                        </div>
                      </label>
                    ) : (
                      <div className="flex items-start gap-2.5 w-full">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isDone ? 'text-emerald-300' : 'text-[#94a3b8]'
                          }`}
                        />
                        <div className="space-y-0.5 flex-1">
                          <span className="font-semibold text-[#5eead4] block">
                            Practice task · {isDone ? 'Completed by candidate' : 'Not yet completed'}
                          </span>
                          <span className="text-slate-200 leading-relaxed block">
                            {imp.practiceTask}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#0b0f17]/70 border border-[#222d40] rounded-xl p-4 text-xs">
            <ul className="space-y-1.5 text-slate-200 list-disc list-inside">
              {report.areasToImprove.map((a, i) => (
                <li key={i} className="leading-relaxed">
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Per-Question Breakdown Accordion */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#14b8a6]" />
            Per-Question Feedback (
            {hasDetailedQuestions
              ? report.questionsDetailed!.length
              : report.perQuestionFeedback.length}
            )
          </h4>
          {hasDetailedQuestions && (
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setAllQuestionsExpanded(true)}
                className="px-2.5 py-1 rounded-lg bg-[#0b0f17] border border-[#222d40] text-[#94a3b8] hover:text-white cursor-pointer"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setAllQuestionsExpanded(false)}
                className="px-2.5 py-1 rounded-lg bg-[#0b0f17] border border-[#222d40] text-[#94a3b8] hover:text-white cursor-pointer"
              >
                Collapse all
              </button>
            </div>
          )}
        </div>

        {hasDetailedQuestions ? (
          <div className="space-y-2.5">
            {report.questionsDetailed!.map((item) => {
              const isOpen = Boolean(expandedQuestions[item.number]);
              const isFromResume = /^From your resume:/i.test(item.source);
              return (
                <div
                  key={item.number}
                  className="bg-[#0b0f17]/80 border border-[#222d40] rounded-xl overflow-hidden text-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleQuestion(item.number)}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-3.5 flex items-start sm:items-center justify-between gap-3 text-left hover:bg-[#182132]/50 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className="font-mono tabular-nums font-bold text-[#14b8a6] shrink-0">
                        Q{item.number}
                      </span>
                      <span className="font-semibold text-white leading-snug">
                        {item.question}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#182132] border border-[#222d40] text-[11px] text-[#94a3b8]">
                        {item.topic}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono tabular-nums font-bold text-[11px] ${questionScoreTone(
                          item.score
                        )}`}
                      >
                        {item.score}/10 ({Math.round(item.score * 10)}%)
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#94a3b8]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#94a3b8]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#222d40]/70 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium ${
                            isFromResume
                              ? 'bg-[#14b8a6]/10 border-[#14b8a6]/35 text-[#5eead4]'
                              : 'bg-[#182132] border-[#222d40] text-slate-200'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                          {item.source}
                        </span>
                        <span className="text-[11px] text-[#94a3b8]">{item.scoreReason}</span>
                      </div>

                      <div className="bg-[#111824] border border-[#222d40] rounded-lg p-3 space-y-2">
                        <div className="font-semibold text-white">Candidate&apos;s Answer</div>
                        {item.candidateAnswer &&
                          item.candidateAnswer.trim() !== item.answerSummary.trim() && (
                            <p className="text-slate-100 leading-relaxed">{item.candidateAnswer}</p>
                          )}
                        <p className="text-slate-300 leading-relaxed">
                          <span className="font-semibold text-[#94a3b8]">Summary: </span>
                          {item.answerSummary}
                        </p>
                        {item.answerQuote && (
                          <blockquote className="border-l-2 border-[#14b8a6]/60 pl-2.5 text-slate-300 italic">
                            &ldquo;{item.answerQuote}&rdquo;
                          </blockquote>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-emerald-500/5 border border-emerald-500/25 rounded-lg p-3 space-y-1">
                          <div className="font-semibold text-emerald-300">Feedback · What went well</div>
                          <p className="text-slate-200 leading-relaxed">{item.whatWentWell}</p>
                        </div>
                        <div className="bg-amber-500/5 border border-amber-500/25 rounded-lg p-3 space-y-1">
                          <div className="font-semibold text-amber-300">Feedback · What was missing</div>
                          <p className="text-slate-200 leading-relaxed">{item.whatWasMissing}</p>
                        </div>
                      </div>

                      {item.missingConcepts.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-semibold text-[#94a3b8]">Expected concepts omitted</div>
                          <div className="flex flex-wrap gap-1.5">
                            {item.missingConcepts.map((concept, cIdx) => (
                              <span
                                key={`${concept}-${cIdx}`}
                                className="px-2 py-0.5 rounded-md bg-[#182132] border border-[#222d40] text-[11px] text-amber-200"
                              >
                                {concept}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.betterAnswerOutline.length > 0 && (
                        <div className="bg-[#111824] border border-[#14b8a6]/25 rounded-lg p-3 space-y-1.5">
                          <div className="font-semibold text-[#5eead4]">
                            What Was Expected (Ideal Answer Hint)
                          </div>
                          <ul className="space-y-1 text-slate-200 list-disc list-inside pl-1">
                            {item.betterAnswerOutline.map((point, pIdx) => (
                              <li key={pIdx} className="leading-relaxed">
                                {point}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex items-start gap-2 text-[#94a3b8] pt-1 border-t border-[#222d40]/50">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-white">Follow-up tip:</strong> {item.followUpTip}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {report.perQuestionFeedback.map((item, idx) => (
              <div
                key={idx}
                className="bg-[#0b0f17]/70 border border-[#222d40] rounded-xl p-4 text-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-white">
                    Q{idx + 1}. {item.question}
                  </p>
                  <span className="font-mono tabular-nums font-bold text-[#14b8a6] shrink-0">
                    {item.score}/100
                  </span>
                </div>
                <p className="text-slate-300">
                  <span className="font-medium text-[#94a3b8]">Your answer:</span>{' '}
                  {item.candidateAnswer}
                </p>
                <p className="text-slate-200">
                  <span className="font-medium text-emerald-300">Feedback:</span> {item.feedback}
                </p>
                <p className="text-[#94a3b8] flex items-start gap-1.5 pt-1">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Ideal answer hint:</strong>{' '}
                    {item.idealAnswerHint}
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Next Steps */}
      {report.nextSteps && report.nextSteps.length > 0 && (
        <div className="bg-[#0b0f17]/80 border border-[#14b8a6]/30 rounded-xl p-5 space-y-3 text-xs">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#14b8a6]" />
            Recommended Next Steps
          </h4>
          <ol className="space-y-2 text-slate-200">
            {report.nextSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-[#14b8a6]/15 border border-[#14b8a6]/40 text-[#5eead4] font-mono tabular-nums font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
