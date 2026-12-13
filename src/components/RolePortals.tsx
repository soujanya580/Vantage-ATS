'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  Bell,
  Building2,
  CheckCircle2,
  Database,
  FileText,
  Loader2,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { HIRING_COMPANIES, TSIT_COMPANY, findCompanyByIdOrName } from '../data/companies';
import { convexRefs, formatIstDisplay, useHasConvexProvider } from '../lib/convexClient';
import {
  approveClientAccountApi,
  fetchAdminOverviewApi,
  fetchClientApplicationsApi,
  fetchClientInterviewDetailApi,
  fetchClientNotificationsApi,
  fetchUserMyDataApi,
  markClientNotificationsReadApi,
  rejectClientAccountApi,
} from '../lib/storage';
import {
  ApplicationRecord,
  AuthUser,
  ClientMatchedCandidateRow,
  ClientNotificationRow,
  InterviewRecord,
} from '../types/ats';
import { CompanyLogo } from './CompanyLogo';
import { InterviewReportView } from './InterviewReportView';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

function ClientMyDataLiveBridge({
  authId,
  onData,
}: {
  authId: string;
  onData: (data: {
    applications: Array<Record<string, unknown>>;
    matches: Array<Record<string, unknown>>;
    interviews: Array<Record<string, unknown>>;
    verification: Array<Record<string, unknown>>;
  }) => void;
}) {
  const live = useQuery(convexRefs.getUserMyData, { authId });
  useEffect(() => {
    if (live) onData(live);
  }, [live, onData]);
  return null;
}

function ClientCompanyLiveBridge({
  authId,
  onLiveCompanySnapshot,
}: {
  authId: string;
  onLiveCompanySnapshot: (snapshot: {
    authorized: boolean;
    applicationsCount: number;
    interviewsCount: number;
    notificationsCount: number;
    aiDecisionsCount: number;
    notifications: Array<Record<string, unknown>>;
  }) => void;
}) {
  const live = useQuery(convexRefs.clientGetLiveCompanyData, { authId });
  useEffect(() => {
    if (!live || !live.authorized) return;
    onLiveCompanySnapshot({
      authorized: true,
      applicationsCount: live.applications.length,
      interviewsCount: live.interviews.length,
      notificationsCount: live.notifications.length,
      aiDecisionsCount: live.aiDecisions.length,
      notifications: live.notifications,
    });
  }, [live, onLiveCompanySnapshot]);
  return null;
}

export function ClientPortalView({ user }: { user: AuthUser }) {
  const hasConvexProvider = useHasConvexProvider();
  const [candidates, setCandidates] = useState<ClientMatchedCandidateRow[]>([]);
  const [notifications, setNotifications] = useState<ClientNotificationRow[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedInterviewId, setSelectedInterviewId] = useState<string | null>(null);
  const [loadingReportDetail, setLoadingReportDetail] = useState(false);
  const [reportDetail, setReportDetail] = useState<
    | (InterviewRecord & {
        candidateName: string;
        candidateEmail: string;
        scheduledAtIst: string;
      })
    | null
  >(null);
  const [reportDetailError, setReportDetailError] = useState<string | null>(null);
  const [liveStats, setLiveStats] = useState<{
    applicationsCount: number;
    interviewsCount: number;
    aiDecisionsCount: number;
  } | null>(null);
  const lastLiveSigRef = useRef<string>('');
  const [myData, setMyData] = useState<{
    applications: Array<Record<string, unknown>>;
    matches: Array<Record<string, unknown>>;
    interviews: Array<Record<string, unknown>>;
    verification: Array<Record<string, unknown>>;
    activity?: Array<Record<string, unknown>>;
  } | null>(null);

  const openReportDrawer = async (interviewId: string) => {
    setSelectedInterviewId(interviewId);
    setLoadingReportDetail(true);
    setReportDetail(null);
    setReportDetailError(null);
    const res = await fetchClientInterviewDetailApi(interviewId);
    if (res?.interview) {
      setReportDetail(res.interview);
    } else {
      setReportDetailError('Could not load interview report details.');
    }
    setLoadingReportDetail(false);
  };

  useEffect(() => {
    let cancelled = false;
    fetchClientApplicationsApi()
      .then((list) => {
        if (!cancelled) setCandidates(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    fetchClientNotificationsApi().then((list) => {
      if (!cancelled) setNotifications(list);
    });
    fetchUserMyDataApi().then((d) => {
      if (!cancelled && d) setMyData(d);
    });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  const handleLiveCompanySnapshot = useCallback(
    (snapshot: {
      authorized: boolean;
      applicationsCount: number;
      interviewsCount: number;
      notificationsCount: number;
      aiDecisionsCount: number;
      notifications: Array<Record<string, unknown>>;
    }) => {
      if (!snapshot.authorized) return;
      setLiveStats({
        applicationsCount: snapshot.applicationsCount,
        interviewsCount: snapshot.interviewsCount,
        aiDecisionsCount: snapshot.aiDecisionsCount,
      });

      const sig = `${snapshot.applicationsCount}:${snapshot.interviewsCount}:${snapshot.notificationsCount}:${snapshot.aiDecisionsCount}`;
      if (lastLiveSigRef.current && lastLiveSigRef.current !== sig) {
        fetchClientApplicationsApi().then((list) => setCandidates(list));
        fetchClientNotificationsApi().then((list) => setNotifications(list));
      }
      lastLiveSigRef.current = sig;
    },
    []
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkAllRead = async () => {
    const updated = await markClientNotificationsReadApi();
    setNotifications(updated);
  };

  const partnerCompany = findCompanyByIdOrName(user.companyId || user.companyName);

  return (
    <div className="space-y-6">
      {hasConvexProvider && (
        <>
          <ClientMyDataLiveBridge
            authId={user.id}
            onData={(live) => setMyData((prev) => ({ ...prev, ...live }))}
          />
          <ClientCompanyLiveBridge
            authId={user.id}
            onLiveCompanySnapshot={handleLiveCompanySnapshot}
          />
        </>
      )}

      <Card className="relative">
        <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CompanyLogo company={partnerCompany} size="lg" />
            <div>
              <h1 className="text-xl font-bold text-foreground">
                Partner Portal — {user.companyName || partnerCompany.name}
              </h1>
              <p className="text-xs text-muted-foreground">
                Company-scoped workspace. Read-only view of candidates, verification checks, and automated AI hiring decisions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {liveStats && (
              <Badge variant="default" className="font-mono text-[10px]">
                <Database className="w-3 h-3" />
                Live Convex · {liveStats.applicationsCount} apps · {liveStats.aiDecisionsCount} decisions
              </Badge>
            )}

            <div className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNotifOpen((v) => !v)}
                className="rounded-xl"
                aria-label="Client AI decision notifications"
              >
                <Bell className="w-4 h-4 text-primary" />
                <span>Alerts</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground font-mono tabular-nums text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
              </Button>

              {notifOpen && (
                <Card className="absolute right-0 mt-2 w-80 sm:w-96 z-40 shadow-2xl">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                      <span className="text-xs font-bold text-foreground">
                        AI Decision Notifications ({notifications.length})
                      </span>
                      {unreadCount > 0 && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={handleMarkAllRead}
                          className="h-auto p-0 text-[11px]"
                        >
                          Mark all as read
                        </Button>
                      )}
                    </div>

                    {notifications.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3 text-center">
                        No AI decisions recorded for your company yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-xl p-3 border space-y-1 ${
                              n.read
                                ? 'bg-background/50 border-border text-muted-foreground'
                                : 'bg-secondary border-primary/40 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">
                                {n.candidateName}
                              </span>
                              <Badge
                                variant={
                                  n.decision === 'Shortlisted'
                                    ? 'success'
                                    : n.decision === 'Next round'
                                    ? 'default'
                                    : 'destructive'
                                }
                              >
                                {n.decision}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-muted-foreground">{n.roleTitle}</div>
                            {n.nextRound && (
                              <div className="text-[11px] text-[#5eead4]">
                                {n.nextRound}
                                {n.nextRoundAtIst ? ` · ${n.nextRoundAtIst}` : ''}
                              </div>
                            )}
                            <p className="text-[11px] leading-relaxed">{n.reason}</p>
                            <div className="text-[10px] text-slate-500">{n.createdAtIst}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            <Badge variant="success">
              <CheckCircle2 className="w-3.5 h-3.5" /> Approved Partner
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Matched &amp; Applied Candidates ({candidates.length})</CardTitle>
            <CardDescription className="mt-1">
              Read-only partner view · All hiring decisions are automated by Mastra AI
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="p-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading matched candidates...
            </div>
          ) : candidates.length === 0 ? (
            <div className="border border-dashed border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
              No candidates have matched or applied to {user.companyName || partnerCompany.name}{' '}
              yet. Real candidate records appear here once resumes are uploaded.
            </div>
          ) : (
            <div className="border border-border rounded-xl overflow-hidden">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow>
                    <TableHead>Candidate</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Match Score</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>AI Interview</TableHead>
                    <TableHead>AI Decision (Read-Only)</TableHead>
                    <TableHead>Skills &amp; Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candidates.map((row) => (
                    <TableRow key={row.id} className="align-top">
                      <TableCell>
                        <div className="font-semibold text-foreground">{row.candidateName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.candidateEmail}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-200 font-medium">{row.roleTitle}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono tabular-nums font-bold text-primary">
                          {row.matchScore}%
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          Min {row.requiredThreshold}%
                        </div>
                      </TableCell>
                      <TableCell className="space-y-0.5">
                        <div className="text-emerald-300 font-medium">{row.verdict}</div>
                        {row.linkedinStatus && (
                          <div className="text-[11px] text-muted-foreground">
                            LinkedIn: {row.linkedinStatus}
                          </div>
                        )}
                        {row.githubStatus && (
                          <div className="text-[11px] text-muted-foreground">
                            GitHub: {row.githubStatus}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap space-y-1.5">
                        {typeof row.interviewScore === 'number' ? (
                          <div>
                            <span className="font-mono tabular-nums font-bold text-emerald-300">
                              {row.interviewScore}/100
                            </span>
                            <div className="text-[11px] text-muted-foreground">
                              {row.interviewRecommendation || row.interviewStatus}
                            </div>
                          </div>
                        ) : (
                          <div className="text-muted-foreground">
                            {row.interviewStatus || 'Not scheduled'}
                          </div>
                        )}
                        {row.interviewId &&
                          (row.interviewStatus === 'Completed' ||
                            typeof row.interviewScore === 'number') && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openReportDrawer(row.interviewId!)}
                              className="h-7 px-2.5 text-[11px] text-[#5eead4]"
                            >
                              <FileText className="w-3 h-3" />
                              View Report
                            </Button>
                          )}
                      </TableCell>
                      <TableCell className="min-w-[200px] space-y-1">
                        {row.aiDecision ? (
                          <>
                            <Badge
                              variant={
                                row.aiDecision === 'Shortlisted'
                                  ? 'success'
                                  : row.aiDecision === 'Next round'
                                  ? 'default'
                                  : 'destructive'
                              }
                            >
                              {row.aiDecision}
                            </Badge>
                            {row.nextRound && (
                              <div className="text-[11px] text-primary">
                                {row.nextRound}
                                {row.nextRoundAtIst ? ` · ${row.nextRoundAtIst}` : ''}
                              </div>
                            )}
                            {row.aiDecisionReason && (
                              <div className="text-[11px] text-slate-300 line-clamp-3">
                                {row.aiDecisionReason}
                              </div>
                            )}
                            {row.decidedAtIst && (
                              <div className="text-[10px] text-slate-500">{row.decidedAtIst}</div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">
                            Awaiting interview completion
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs space-y-1">
                        <div className="text-slate-200 truncate">
                          {row.skills.slice(0, 6).join(', ')}
                        </div>
                        {row.reason && (
                          <div className="text-[11px] text-muted-foreground line-clamp-2">
                            {row.reason}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Sheet
        open={Boolean(selectedInterviewId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedInterviewId(null);
            setReportDetail(null);
          }
        }}
      >
        <SheetContent side="right" className="max-w-4xl p-0 flex flex-col">
          <SheetHeader className="px-6 py-4 bg-card border-b border-border pr-14">
            <SheetTitle className="text-sm">
              {reportDetail
                ? `${reportDetail.candidateName} — ${reportDetail.roleTitle}`
                : 'Candidate Interview Report'}
            </SheetTitle>
            <SheetDescription>
              Read-only partner view · Full evaluation &amp; transcript
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {loadingReportDetail ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading interview report...
              </div>
            ) : reportDetailError || !reportDetail ? (
              <Alert variant="warning">
                <AlertDescription>
                  {reportDetailError || 'Interview report not found.'}
                </AlertDescription>
              </Alert>
            ) : (
              <>
                <InterviewReportView interview={reportDetail} readOnly />
                {reportDetail.transcript.length > 0 && (
                  <Card>
                    <CardContent className="p-5 space-y-3 text-xs">
                      <h4 className="font-bold text-foreground">
                        Full Interview Transcript ({reportDetail.transcript.length} turns)
                      </h4>
                      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {reportDetail.transcript.map((t) => (
                          <div
                            key={t.id}
                            className="bg-background border border-border rounded-xl p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span
                                className={
                                  t.speaker === 'AI Interviewer'
                                    ? 'font-bold text-primary'
                                    : 'font-bold text-foreground'
                                }
                              >
                                {t.speaker}
                                {t.via ? ` (${t.via})` : ''}
                                {typeof t.durationSeconds === 'number'
                                  ? ` · ${t.durationSeconds}s`
                                  : ''}
                              </span>
                              <span className="font-mono">{formatIstDisplay(t.timestamp)}</span>
                            </div>
                            <p className="text-slate-200 leading-relaxed">{t.text}</p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Client "My data" scoped strictly to signed-in client authId */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <CardTitle>My data</CardTitle>
          </div>
          <CardDescription>
            Own partner account activity &amp; records scoped to {user.email}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-background/75 border border-border rounded-xl p-3">
              <div className="text-muted-foreground">Role</div>
              <div className="text-foreground font-semibold mt-1 capitalize">{user.role}</div>
            </div>
            <div className="bg-background/75 border border-border rounded-xl p-3">
              <div className="text-muted-foreground">Login Count</div>
              <div className="font-mono font-bold tabular-nums text-primary mt-1">
                {user.loginCount ?? 0}
              </div>
            </div>
            <div className="bg-background/75 border border-border rounded-xl p-3">
              <div className="text-muted-foreground">Last Login (IST)</div>
              <div className="text-foreground mt-1">{formatIstDisplay(user.lastLoginAt)}</div>
            </div>
            <div className="bg-background/75 border border-border rounded-xl p-3">
              <div className="text-muted-foreground">My Activity Events</div>
              <div className="font-mono font-bold tabular-nums text-primary mt-1">
                {myData?.activity?.length ?? 0}
              </div>
            </div>
          </div>

          {myData?.activity && myData.activity.length > 0 ? (
            <div className="border border-border rounded-xl overflow-hidden">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Time (IST)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {myData.activity.slice(0, 15).map((act, idx) => (
                    <TableRow key={String(act.id || idx)}>
                      <TableCell className="font-mono text-primary">
                        {String(act.action || '')}
                      </TableCell>
                      <TableCell className="text-slate-200">
                        {String(act.details || act.summary || '')}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {formatIstDisplay(act.atMs ?? act.at ?? act.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="border border-dashed border-border rounded-xl p-5 text-center text-xs text-muted-foreground">
              No activity rows yet
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminPortalView({
  user,
  onOpenDataExplorer,
}: {
  user: AuthUser;
  onOpenDataExplorer?: () => void;
}) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [interviews, setInterviews] = useState<
    Array<{
      id: string;
      userId: string;
      companyId: string;
      companyName: string;
      roleTitle: string;
      scheduledDate: string;
      startTime: string;
      mode: string;
      status: string;
      overallScore?: number;
      recommendation?: string;
    }>
  >([]);
  const [companyFilter, setCompanyFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchAdminOverviewApi()
      .then((data) => {
        if (cancelled) return;
        setUsers(data.users);
        setApplications(data.applications);
        setInterviews(data.interviews ?? []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  const clientAccounts = users.filter((u) => u.role === 'client');

  const handleApprove = async (clientId: string) => {
    const updatedUsers = await approveClientAccountApi(clientId);
    if (updatedUsers.length > 0) {
      setUsers(updatedUsers);
    }
  };

  const handleReject = async (clientId: string) => {
    const updatedUsers = await rejectClientAccountApi(clientId);
    if (updatedUsers.length > 0) {
      setUsers(updatedUsers);
    }
  };

  const companyStats = useMemo(() => {
    return HIRING_COMPANIES.map((c) => {
      const appCount = applications.filter(
        (a) => a.companyId === c.id || a.companyName.toLowerCase() === c.name.toLowerCase()
      ).length;
      const intCount = interviews.filter(
        (i) => i.companyId === c.id || i.companyName.toLowerCase() === c.name.toLowerCase()
      ).length;
      return {
        company: c,
        rolesCount: c.jds.length,
        appCount,
        intCount,
      };
    });
  }, [applications, interviews]);

  const filteredApplications = useMemo(() => {
    if (companyFilter === 'All') return applications;
    return applications.filter(
      (a) => a.companyId === companyFilter || a.companyName === companyFilter
    );
  }, [applications, companyFilter]);

  const filteredInterviews = useMemo(() => {
    if (companyFilter === 'All') return interviews;
    return interviews.filter(
      (i) => i.companyId === companyFilter || i.companyName === companyFilter
    );
  }, [interviews, companyFilter]);

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Admin Workspace</h1>
              <p className="text-xs text-muted-foreground">
                Approve or reject partner clients, monitor stats across all 10 hiring companies, and browse all Convex tables.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs text-muted-foreground tabular-nums">
              {users.length} account(s) · {applications.length} application(s) ·{' '}
              {interviews.length} interview(s)
            </div>
            {onOpenDataExplorer && (
              <Button
                type="button"
                size="sm"
                onClick={onOpenDataExplorer}
                className="rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
              >
                <Database className="w-3.5 h-3.5" />
                Open Data Explorer
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Per-Company Stats Grid (10 companies) */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>Hiring Companies Overview (10 Companies · 31 Roles)</CardTitle>
          <select
            aria-label="Filter admin overview by company"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="h-8 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
          >
            <option value="All">All companies (10)</option>
            {HIRING_COMPANIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {companyStats.map(({ company, rolesCount, appCount, intCount }) => {
              const active = companyFilter === company.id;
              return (
                <button
                  key={company.id}
                  type="button"
                  onClick={() =>
                    setCompanyFilter((prev) => (prev === company.id ? 'All' : company.id))
                  }
                  className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'bg-[#132a2e] border-primary'
                      : 'bg-background/65 border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <CompanyLogo company={company} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">
                        {company.name}
                      </div>
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {rolesCount} roles
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums pt-1 border-t border-border/60">
                    <span>{appCount} apps</span>
                    <span>{intCount} interviews</span>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Partner Approvals & Rejections */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" />
            Partner Client Accounts ({clientAccounts.length})
          </CardTitle>
        </CardHeader>

        <CardContent>
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading accounts...</p>
          ) : clientAccounts.length === 0 ? (
            <p className="text-xs text-muted-foreground">No partner companies have registered yet.</p>
          ) : (
            <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden">
              {clientAccounts.map((c) => {
                const comp = findCompanyByIdOrName(c.companyId || c.companyName || TSIT_COMPANY.id);
                const status = c.approvalStatus ?? (c.approved ? 'approved' : 'pending');
                return (
                  <div
                    key={c.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 bg-background/40"
                  >
                    <div className="flex items-center gap-3">
                      <CompanyLogo company={comp} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {c.companyName || c.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {c.name} ({c.email})
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      {status === 'approved' ? (
                        <Badge variant="success">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                        </Badge>
                      ) : status === 'rejected' ? (
                        <>
                          <Badge variant="destructive">
                            <XCircle className="w-3.5 h-3.5" /> Rejected
                          </Badge>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleApprove(c.id)}
                          >
                            Approve
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleApprove(c.id)}
                            className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                          >
                            Approve Partner
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => handleReject(c.id)}
                            className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300"
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Real Candidate Applications & Interviews */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Candidate Applications ({filteredApplications.length})
            </CardTitle>
            <span className="text-[11px] text-muted-foreground">Real records only</span>
          </CardHeader>

          <CardContent>
            {filteredApplications.length === 0 ? (
              <div className="border border-dashed border-border rounded-xl p-6 text-center text-xs text-muted-foreground">
                No candidate applications recorded for the selected company filter.
              </div>
            ) : (
              <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                {filteredApplications.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-4 bg-background/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {entry.candidateName} ·{' '}
                        <span className="text-primary">{entry.companyName}</span>
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {entry.roleTitle} · {formatIstDisplay(entry.appliedAt)}
                      </p>
                    </div>
                    <div className="text-right text-xs shrink-0">
                      <div className="font-mono tabular-nums font-bold text-primary">
                        {entry.matchScore}%
                      </div>
                      <div className="text-emerald-300 font-medium">{entry.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle>Scheduled &amp; Completed Interviews ({filteredInterviews.length})</CardTitle>
            <span className="text-[11px] text-muted-foreground">Across 10 companies</span>
          </CardHeader>

          <CardContent>
            {filteredInterviews.length === 0 ? (
              <div className="border border-dashed border-border rounded-xl p-6 text-center text-xs text-muted-foreground">
                No interviews recorded for the selected company filter.
              </div>
            ) : (
              <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                {filteredInterviews.map((iv) => (
                  <div
                    key={iv.id}
                    className="p-4 bg-background/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {iv.companyName} — {iv.roleTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {iv.scheduledDate} · {iv.startTime} · Mode: {iv.mode}
                      </p>
                    </div>
                    <div className="text-right text-xs shrink-0">
                      <div className="font-semibold text-primary">{iv.status}</div>
                      {typeof iv.overallScore === 'number' && (
                        <div className="font-mono tabular-nums text-emerald-300">
                          {iv.overallScore}/100
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
