'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  ArrowLeft,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileText,
  Play,
  RefreshCw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ALL_OPEN_ROLES, TSIT_COMPANY, findCompanyByIdOrName } from '../data/companies';
import { convexRefs, formatIstDisplay, useHasConvexProvider } from '../lib/convexClient';
import { downloadInterviewIcs } from '../lib/pdfExport';
import { ApplicationRecord, CompanyInfo, InterviewRecord, JobDescription } from '../types/ats';
import { CompanyLogo } from './CompanyLogo';
import {
  InterviewReportErrorCard,
  InterviewReportSkeleton,
  InterviewReportView,
} from './InterviewReportView';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

function UserConvexSyncBadgeBridge({
  authId,
  mode,
}: {
  authId: string;
  mode: 'applications' | 'interviews';
}) {
  const live = useQuery(convexRefs.getUserMyData, { authId });
  if (!live) return null;
  const count = mode === 'applications' ? live.applications.length : live.interviews.length;
  return (
    <Badge variant="default" className="font-mono text-[10px]">
      <Database className="w-3 h-3" />
      Live Convex · {count}
    </Badge>
  );
}

export function ApplicationsListView({
  userId,
  applications,
  onScheduleForApplication,
  onOpenInterviews,
}: {
  userId?: string;
  applications: ApplicationRecord[];
  onScheduleForApplication?: (app: ApplicationRecord) => void;
  onOpenInterviews?: () => void;
}) {
  const hasConvexProvider = useHasConvexProvider();

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg">My applications ({applications.length})</CardTitle>
          <CardDescription>
            Track each application through scheduling, completion, and automated AI hiring decisions.
          </CardDescription>
        </div>
        {hasConvexProvider && userId && (
          <UserConvexSyncBadgeBridge authId={userId} mode="applications" />
        )}
      </CardHeader>

      <CardContent>
        {applications.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            You haven&apos;t applied to any roles yet. Click Apply on any role in Matches or Open Roles to begin.
          </div>
        ) : (
          <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden">
            {applications.map((app) => {
              const finalOutcome =
                app.aiDecision ||
                (app.status === 'Shortlisted' ||
                app.status === 'Next round' ||
                app.status === 'Rejected'
                  ? app.status
                  : null);

              const stages = [
                'Applied',
                'Interview scheduled',
                'Interview completed',
                finalOutcome || 'AI Decision',
              ];

              let currentStageIdx = 0;
              if (finalOutcome || app.status === 'Result') currentStageIdx = 3;
              else if (app.status === 'Interview completed') currentStageIdx = 2;
              else if (app.status === 'Interview scheduled') currentStageIdx = 1;

              const badgeVariant =
                finalOutcome === 'Shortlisted'
                  ? 'success'
                  : finalOutcome === 'Next round'
                  ? 'default'
                  : 'destructive';

              return (
                <div key={app.id} className="p-5 bg-background/40 flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <CompanyLogo
                        company={findCompanyByIdOrName(app.companyId || app.companyName)}
                        size="md"
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {app.companyName || TSIT_COMPANY.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">{app.roleTitle}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Applied {formatIstDisplay(app.appliedAt)} · Verification: {app.verdict}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono tabular-nums font-bold text-primary">
                        {app.matchScore}% JD match
                        {typeof app.requiredThreshold === 'number'
                          ? ` (min ${app.requiredThreshold}%)`
                          : ''}
                      </span>
                      {typeof app.interviewScore === 'number' && (
                        <span className="font-mono tabular-nums font-bold text-emerald-300">
                          Interview: {app.interviewScore}/100 ({app.interviewRecommendation})
                        </span>
                      )}
                      {finalOutcome && (
                        <Badge variant={badgeVariant}>
                          {finalOutcome}
                          {finalOutcome === 'Next round' && app.nextRound
                            ? ` · ${app.nextRound}`
                            : ''}
                        </Badge>
                      )}
                      {app.status === 'Applied' && onScheduleForApplication ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => onScheduleForApplication(app)}
                          className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                        >
                          Schedule AI interview
                        </Button>
                      ) : onOpenInterviews ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={onOpenInterviews}
                        >
                          {app.status === 'Result' || finalOutcome
                            ? 'View Interview Result'
                            : 'View Interview'}
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {(app.aiDecisionReason || app.nextRoundAtIst) && (
                    <div className="bg-card border border-border rounded-xl px-4 py-3 text-xs space-y-1">
                      {app.nextRoundAtIst && (
                        <div className="text-primary font-medium">
                          Next round ({app.nextRound || 'Scheduled'}): {app.nextRoundAtIst}
                        </div>
                      )}
                      {app.aiDecisionReason && (
                        <div className="text-slate-200 leading-relaxed">
                          <span className="font-semibold text-foreground">AI Decision Reason: </span>
                          {app.aiDecisionReason}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status Progression Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    {stages.map((stage, idx) => {
                      const reached = idx <= currentStageIdx;
                      const active = idx === currentStageIdx;
                      return (
                        <div
                          key={`${app.id}-${stage}-${idx}`}
                          className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                            active
                              ? stage === 'Rejected'
                                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 font-semibold'
                                : 'bg-primary/15 border-primary text-foreground font-semibold'
                              : reached
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-card/60 border-border text-muted-foreground'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{stage}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatCountdown(scheduledForIso: string, nowMs: number): string {
  const target = new Date(scheduledForIso).getTime();
  const diff = target - nowMs;
  if (diff <= 0 && diff >= -30 * 60_000) return 'In progress / Starting now';
  if (diff < 0) return 'Window elapsed';
  const totalMins = Math.floor(diff / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const secs = Math.floor((diff % 60_000) / 1000);
  if (days > 0) return `Starts in ${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `Starts in ${hours}h ${mins}m`;
  return `Starts in ${mins}m ${String(secs).padStart(2, '0')}s`;
}

function statusBadgeVariant(
  status: InterviewRecord['status']
): 'success' | 'default' | 'warning' | 'destructive' {
  switch (status) {
    case 'Live':
    case 'Completed':
      return 'success';
    case 'Scheduled':
      return 'default';
    case 'Missed':
      return 'warning';
    case 'Cancelled':
      return 'destructive';
  }
}

interface InterviewsListViewProps {
  userId?: string;
  interviews: InterviewRecord[];
  companies?: CompanyInfo[];
  hasResume: boolean;
  localVideoUrls: Record<string, string>;
  evaluatingReportId?: string | null;
  reportErrorById?: Record<string, string>;
  onRetryEvaluate?: (interviewId: string) => void;
  onTogglePracticeTask?: (interviewId: string, taskIndex: number) => void;
  onStartDeviceCheck: (interview: InterviewRecord) => void;
  onReschedule: (interview: InterviewRecord) => void;
  onUpdateInterview: (interviewId: string, patch: Partial<InterviewRecord>) => void;
  onQuickSchedule: (company: CompanyInfo, jd: JobDescription) => void;
}

export function InterviewsListView({
  userId,
  interviews,
  companies,
  hasResume,
  localVideoUrls,
  evaluatingReportId = null,
  reportErrorById = {},
  onRetryEvaluate,
  onTogglePracticeTask,
  onStartDeviceCheck,
  onReschedule,
  onUpdateInterview,
  onQuickSchedule,
}: InterviewsListViewProps) {
  const hasConvexProvider = useHasConvexProvider();
  const openRolesList = useMemo(
    () =>
      companies && companies.length > 0
        ? companies.flatMap((company) => company.jds.map((jd) => ({ company, jd })))
        : ALL_OPEN_ROLES,
    [companies]
  );
  const [tab, setTab] = useState<'Upcoming' | 'Past'>('Upcoming');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showQuickScheduler, setShowQuickScheduler] = useState(false);
  const [quickKey, setQuickKey] = useState(
    `${ALL_OPEN_ROLES[0].company.id}::${ALL_OPEN_ROLES[0].jd.id}`
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const upcoming = useMemo(
    () =>
      interviews
        .filter((i) => i.status === 'Scheduled' || i.status === 'Live')
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()),
    [interviews]
  );

  const past = useMemo(
    () =>
      interviews
        .filter((i) => i.status === 'Completed' || i.status === 'Missed' || i.status === 'Cancelled')
        .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime()),
    [interviews]
  );

  const selectedInterview = useMemo(
    () => interviews.find((i) => i.id === selectedId) || null,
    [interviews, selectedId]
  );

  const autoEvaluatedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (
      selectedInterview &&
      selectedInterview.status === 'Completed' &&
      !selectedInterview.report &&
      selectedInterview.transcript.length > 0 &&
      evaluatingReportId !== selectedInterview.id &&
      !reportErrorById[selectedInterview.id] &&
      onRetryEvaluate &&
      !autoEvaluatedIdsRef.current.has(selectedInterview.id)
    ) {
      autoEvaluatedIdsRef.current.add(selectedInterview.id);
      onRetryEvaluate(selectedInterview.id);
    }
  }, [evaluatingReportId, onRetryEvaluate, reportErrorById, selectedInterview]);

  if (selectedInterview) {
    const startMs = new Date(selectedInterview.scheduledFor).getTime();
    const endMs = startMs + selectedInterview.durationMinutes * 60_000;
    const withinStartWindow = nowMs >= startMs - 5 * 60_000 && nowMs <= endMs;
    const isUpcoming = selectedInterview.status === 'Scheduled' || selectedInterview.status === 'Live';

    return (
      <section className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelectedId(null)}
            className="rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to My interviews
          </Button>

          <Badge variant={statusBadgeVariant(selectedInterview.status)}>
            {selectedInterview.status}
          </Badge>
        </div>

        {/* Detail Header */}
        <Card>
          <CardContent className="p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
              <div className="flex items-center gap-4">
                <CompanyLogo
                  company={findCompanyByIdOrName(
                    selectedInterview.companyId || selectedInterview.companyName
                  )}
                  size="lg"
                />
                <div>
                  <h2 className="text-xl font-bold text-foreground">
                    {selectedInterview.companyName} — {selectedInterview.roleTitle}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-primary" />
                      {selectedInterview.scheduledDate} · {selectedInterview.startTime} –{' '}
                      {selectedInterview.endTime} ({selectedInterview.timeZone})
                    </span>
                    <span>·</span>
                    <span>{selectedInterview.durationMinutes} minutes</span>
                    <span>·</span>
                    <span>Mode: {selectedInterview.mode}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                      {selectedInterview.interviewerName}
                    </span>
                  </p>
                  {isUpcoming && (
                    <p className="text-xs font-mono tabular-nums text-primary mt-1.5">
                      {formatCountdown(selectedInterview.scheduledFor, nowMs)}
                    </p>
                  )}
                </div>
              </div>

              {isUpcoming && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => downloadInterviewIcs(selectedInterview)}
                    className="rounded-xl"
                  >
                    <Download className="w-3.5 h-3.5 text-primary" />
                    Add to calendar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onReschedule(selectedInterview)}
                    className="rounded-xl"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-primary" />
                    Reschedule
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setCancelConfirmId(selectedInterview.id)}
                    className="rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Cancel
                  </Button>
                </div>
              )}
            </div>

            {cancelConfirmId === selectedInterview.id && (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  <span>Cancel this interview? You can schedule a new slot anytime.</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setCancelConfirmId(null)}
                    >
                      Keep Interview
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        onUpdateInterview(selectedInterview.id, { status: 'Cancelled' });
                        setCancelConfirmId(null);
                      }}
                    >
                      Confirm Cancel
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* Prep Checklist + Covered JD Topics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-background/70 border border-border rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Preparation Checklist</h3>
                <div className="space-y-2.5 text-xs">
                  {(
                    [
                      { key: 'camera', label: 'Camera positioned & lighting ready' },
                      { key: 'microphone', label: 'Microphone & speaker audio tested' },
                      { key: 'quietPlace', label: 'Quiet place with stable internet' },
                      { key: 'resumeReady', label: 'Real parsed resume reviewed & ready' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 text-slate-200 cursor-pointer select-none"
                    >
                      <Checkbox
                        checked={selectedInterview.checklist[item.key]}
                        onCheckedChange={(checked) =>
                          onUpdateInterview(selectedInterview.id, {
                            checklist: {
                              ...selectedInterview.checklist,
                              [item.key]: Boolean(checked),
                            },
                          })
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="bg-background/70 border border-border rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Topics Covered (from JD)</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {selectedInterview.jdSummary}
                </p>
                <p className="text-xs text-slate-200">
                  <span className="font-semibold text-primary">JD Focus Skills:</span>{' '}
                  {selectedInterview.requiredSkills.join(', ')}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  8 adaptive questions: Project-Based, Technical, Scenario, and Behavioral with 2-minute per-question pacing.
                </p>
              </div>
            </div>

            {isUpcoming && (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  {withinStartWindow
                    ? 'Your interview window is open.'
                    : 'Standard Start opens 5 minutes before scheduled start time. Use Start now (demo) to test anytime.'}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onStartDeviceCheck(selectedInterview)}
                    className="rounded-xl"
                  >
                    <Play className="w-3.5 h-3.5 text-primary" />
                    Start now (demo)
                  </Button>
                  <Button
                    type="button"
                    disabled={!withinStartWindow}
                    onClick={() => onStartDeviceCheck(selectedInterview)}
                    className="rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start interview
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Evaluation Report, Skeleton, or Retry Card (if Completed) */}
        {evaluatingReportId === selectedInterview.id ? (
          <InterviewReportSkeleton
            companyName={selectedInterview.companyName}
            roleTitle={selectedInterview.roleTitle}
          />
        ) : reportErrorById[selectedInterview.id] && !selectedInterview.report ? (
          <InterviewReportErrorCard
            interview={selectedInterview}
            errorMessage={reportErrorById[selectedInterview.id]}
            retrying={evaluatingReportId === selectedInterview.id}
            onRetry={
              onRetryEvaluate ? () => onRetryEvaluate(selectedInterview.id) : undefined
            }
          />
        ) : selectedInterview.report ? (
          <InterviewReportView
            interview={selectedInterview}
            localVideoUrl={localVideoUrls[selectedInterview.id]}
            onTogglePracticeTask={onTogglePracticeTask}
          />
        ) : selectedInterview.status === 'Completed' && selectedInterview.transcript.length > 0 ? (
          <InterviewReportErrorCard
            interview={selectedInterview}
            errorMessage="Evaluation report has not been generated yet for this completed transcript."
            retrying={evaluatingReportId === selectedInterview.id}
            onRetry={
              onRetryEvaluate ? () => onRetryEvaluate(selectedInterview.id) : undefined
            }
          />
        ) : null}

        {selectedInterview.transcript.length > 0 && (
          <Card>
            <CardContent className="p-6 space-y-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                Saved Interview Transcript ({selectedInterview.transcript.length} messages)
              </h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {selectedInterview.transcript.map((entry) => (
                  <div
                    key={entry.id}
                    className="bg-background/70 border border-border rounded-xl p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {entry.speaker} {entry.via ? `(${entry.via})` : ''}
                      </span>
                      <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{entry.text}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </section>
    );
  }

  const displayed = tab === 'Upcoming' ? upcoming : past;
  const quickEntry =
    openRolesList.find(({ company, jd }) => `${company.id}::${jd.id}` === quickKey) ??
    openRolesList[0];

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 space-y-0">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">My interviews</CardTitle>
            {hasConvexProvider && userId && (
              <UserConvexSyncBadgeBridge authId={userId} mode="interviews" />
            )}
          </div>
          <CardDescription className="mt-1">
            AI mock &amp; role-tailored interviews grounded strictly in your real resume and selected company JD.
          </CardDescription>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'Upcoming' | 'Past')}>
            <TabsList>
              <TabsTrigger value="Upcoming">Upcoming ({upcoming.length})</TabsTrigger>
              <TabsTrigger value="Past">Past ({past.length})</TabsTrigger>
            </TabsList>
          </Tabs>

          {hasResume && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowQuickScheduler((v) => !v)}
              className="rounded-xl h-10"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-primary" />
              Schedule
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {showQuickScheduler && hasResume && (
          <div className="bg-background/80 border border-border rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-muted-foreground font-medium">Pick company &amp; role:</span>
            <select
              value={quickKey}
              onChange={(e) => setQuickKey(e.target.value)}
              className="h-9 bg-card border border-border rounded-lg px-3 text-foreground max-w-full"
            >
              {openRolesList.map(({ company, jd }) => {
                const k = `${company.id}::${jd.id}`;
                return (
                  <option key={k} value={k}>
                    {company.name} — {jd.title} ({jd.department})
                  </option>
                );
              })}
            </select>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setShowQuickScheduler(false);
                onQuickSchedule(quickEntry.company, quickEntry.jd);
              }}
              className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
            >
              Choose Date &amp; Time
            </Button>
          </div>
        )}

        {displayed.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            {tab === 'Upcoming'
              ? 'No upcoming interviews scheduled. Open any TSIT role card or click Schedule above to pick a 30-minute slot.'
              : 'No past interviews yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayed.map((item) => (
              <div
                key={item.id}
                className="bg-background/70 border border-border hover:border-primary/50 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <CompanyLogo
                        company={findCompanyByIdOrName(item.companyId || item.companyName)}
                        size="md"
                      />
                      <div>
                        <h3 className="text-sm font-bold text-foreground">
                          {item.companyName || TSIT_COMPANY.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">{item.roleTitle}</p>
                      </div>
                    </div>
                    <Badge variant={statusBadgeVariant(item.status)}>{item.status}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 bg-card border border-border rounded-lg p-3">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Date &amp; Time</span>
                      <span className="font-medium text-foreground">
                        {item.scheduledDate} · {item.startTime}–{item.endTime}
                      </span>
                      <span className="text-[10px] text-muted-foreground block">
                        {item.timeZone}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Format</span>
                      <span className="font-medium text-foreground">
                        {item.mode} · {item.durationMinutes} mins
                      </span>
                      <span className="text-[10px] text-muted-foreground block">
                        {item.interviewerName}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  {item.status === 'Scheduled' || item.status === 'Live' ? (
                    <span className="text-xs font-mono tabular-nums text-primary flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatCountdown(item.scheduledFor, nowMs)}
                    </span>
                  ) : evaluatingReportId === item.id ? (
                    <span className="text-xs text-primary">Generating detailed report...</span>
                  ) : item.report ? (
                    <span className="text-xs font-mono tabular-nums font-bold text-emerald-300">
                      Score: {item.report.overallScore}/100 ({item.report.recommendation})
                    </span>
                  ) : reportErrorById[item.id] ? (
                    <span className="text-xs text-amber-300">Report needs retry</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">No score recorded</span>
                  )}

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedId(item.id)}
                  >
                    {item.status === 'Completed' ? 'View Report' : 'Open Details'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
