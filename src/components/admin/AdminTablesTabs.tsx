'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { formatIstDisplay } from '../../lib/convexClient';
import { downloadJdPdf } from '../../lib/pdfExport';
import {
  AdminOverviewAnalyticsPayload,
  addAdminCustomRoleApi,
  approveClientAccountApi,
  fetchAdminInterviewDetailApi,
  rejectClientAccountWithResultApi,
  signOutAllSessionsApi,
} from '../../lib/storage';
import { CompanyInfo, InterviewRecord, JobDescription } from '../../types/ats';
import { CompanyLogo } from '../CompanyLogo';
import { InterviewReportView } from '../InterviewReportView';
import { JdPreviewDrawer } from '../JdPreviewDrawer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';

function formatSec(sec: number | null): string {
  if (sec === null || sec === undefined) return 'Active';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function decisionVariant(
  decision: string | null | undefined
): 'success' | 'warning' | 'destructive' | 'secondary' {
  if (decision === 'Shortlisted') return 'success';
  if (decision === 'Next round') return 'warning';
  if (decision === 'Rejected') return 'destructive';
  return 'secondary';
}

/* ==================== 1. CLIENTS TAB ==================== */
export function AdminClientsTab({
  clients,
  onReload,
  onNotify,
}: {
  clients: AdminOverviewAnalyticsPayload['clients'];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string; company: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const status = c.approvalStatus ?? (c.approved ? 'approved' : 'pending');
      if (filter !== 'all' && status !== filter) return false;
      if (q) {
        return `${c.name} ${c.email} ${c.companyName || ''}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [clients, filter, search]);

  const handleApprove = async (clientId: string, label: string) => {
    setBusyId(clientId);
    try {
      await approveClientAccountApi(clientId);
      await onReload();
      onNotify(`Approved partner access for ${label}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError('A non-empty rejection reason is required.');
      return;
    }
    setBusyId(rejectTarget.id);
    setRejectError(null);
    try {
      const res = await rejectClientAccountWithResultApi(rejectTarget.id, rejectReason.trim());
      if (!res.ok) {
        setRejectError(res.error || 'Failed to reject client.');
        return;
      }
      await onReload();
      onNotify(`Rejected client request for ${rejectTarget.company}.`);
      setRejectTarget(null);
      setRejectReason('');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" /> Partner Client Accounts ({clients.length})
          </CardTitle>
          <CardDescription className="mt-1">
            Approve pending client access or reject with a required reason (recorded in Convex &amp; IST audit log).
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner or company..."
              className="pl-9 w-56 text-xs"
            />
          </div>
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={filter === st ? 'default' : 'outline'}
              onClick={() => setFilter(st)}
              className="capitalize"
            >
              {st}
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {filtered.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-10 text-center text-xs text-muted-foreground">
            No client accounts match this filter.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="px-4">Partner</TableHead>
                  <TableHead className="px-4">Company</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4">Registered (IST)</TableHead>
                  <TableHead className="px-4">Last Login (IST)</TableHead>
                  <TableHead className="px-4">Decision Note</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c) => {
                  const status = c.approvalStatus ?? (c.approved ? 'approved' : 'pending');
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="px-4">
                        <div className="font-semibold text-foreground">{c.name}</div>
                        <div className="text-muted-foreground">{c.email}</div>
                      </TableCell>
                      <TableCell className="px-4 text-foreground font-medium">{c.companyName || '—'}</TableCell>
                      <TableCell className="px-4">
                        <Badge
                          variant={
                            status === 'approved'
                              ? 'success'
                              : status === 'rejected'
                              ? 'destructive'
                              : 'warning'
                          }
                          className="capitalize"
                        >
                          {status}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 font-mono text-[11px] text-muted-foreground">{c.registeredAtIst}</TableCell>
                      <TableCell className="px-4 font-mono text-[11px] text-muted-foreground">{c.lastLoginAtIst}</TableCell>
                      <TableCell className="px-4 text-slate-300 max-w-[220px] truncate" title={c.decisionReason || ''}>
                        {c.decisionReason || '—'}
                      </TableCell>
                      <TableCell className="px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {status !== 'approved' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === c.id}
                              onClick={() => handleApprove(c.id, c.companyName || c.name)}
                              className="bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-200"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {status === 'rejected' ? 'Re-open & Approve' : 'Approve'}
                            </Button>
                          )}
                          {status !== 'rejected' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === c.id}
                              onClick={() => {
                                setRejectTarget({
                                  id: c.id,
                                  name: c.name,
                                  company: c.companyName || c.name,
                                });
                                setRejectReason('');
                                setRejectError(null);
                              }}
                              className="bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-200"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {/* Reject Reason Modal */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Partner Account</DialogTitle>
            <DialogDescription>
              Provide a clear reason for rejecting <strong className="text-foreground">{rejectTarget?.name}</strong> (
              {rejectTarget?.company}). This reason will be displayed when the client signs in.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReject} className="space-y-4">
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Unverified corporate email domain — please register using official company domain."
              className="w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {rejectError && <p className="text-xs text-rose-300">{rejectError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="sm" disabled={busyId === rejectTarget?.id}>
                {busyId === rejectTarget?.id ? 'Rejecting...' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ==================== 2. CANDIDATES TAB ==================== */
export function AdminCandidatesTab({
  candidates,
  onSelectCandidate,
}: {
  candidates: AdminOverviewAnalyticsPayload['candidates'];
  onSelectCandidate: (authId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (decisionFilter !== 'All') {
        if ((c.latestAiDecision || 'Pending') !== decisionFilter) return false;
      }
      if (q) {
        return `${c.name} ${c.email} ${c.currentTitle} ${c.bestMatchCompany}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [candidates, decisionFilter, search]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" /> Registered Candidates ({candidates.length})
          </CardTitle>
          <CardDescription className="mt-1">
            Click any candidate row to open their 7-tab profile dossier. AI hiring decisions are strictly read-only.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role..."
              className="pl-9 w-52 text-xs"
            />
          </div>
          <select
            value={decisionFilter}
            onChange={(e) => setDecisionFilter(e.target.value)}
            className="h-9 rounded-lg bg-background border border-input px-3 text-xs text-foreground"
          >
            <option value="All">All AI Decisions</option>
            <option value="Shortlisted">Shortlisted</option>
            <option value="Next round">Next round</option>
            <option value="Rejected">Rejected</option>
            <option value="Pending">Pending</option>
          </select>
        </div>
      </CardHeader>

      <CardContent>
        {filtered.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-10 text-center text-xs text-muted-foreground">
            No candidates match your filter.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="px-4">Candidate</TableHead>
                  <TableHead className="px-4">Best Match</TableHead>
                  <TableHead className="px-4">LinkedIn / GitHub</TableHead>
                  <TableHead className="px-4">Interview</TableHead>
                  <TableHead className="px-4">AI Decision (Read-Only)</TableHead>
                  <TableHead className="px-4">Last Login (IST)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c) => (
                  <TableRow
                    key={c.authId}
                    onClick={() => onSelectCandidate(c.authId)}
                    className="cursor-pointer"
                  >
                    <TableCell className="px-4">
                      <div className="font-semibold text-foreground">{c.name}</div>
                      <div className="text-muted-foreground">{c.email}</div>
                    </TableCell>
                    <TableCell className="px-4">
                      {c.bestMatchScore !== null ? (
                        <div>
                          <span className="font-mono font-bold tabular-nums text-primary">{c.bestMatchScore}%</span>
                          <span className="text-muted-foreground ml-1.5">{c.bestMatchCompany}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">No resume</span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 space-y-0.5">
                      <div className="text-slate-200">LI: {c.linkedinStatus}</div>
                      <div className="text-muted-foreground">GH: {c.githubStatus}</div>
                    </TableCell>
                    <TableCell className="px-4 font-mono tabular-nums text-foreground">
                      {c.latestInterviewScore !== null ? `${c.latestInterviewScore}/100` : c.latestInterviewStatus}
                    </TableCell>
                    <TableCell className="px-4">
                      <Badge variant={decisionVariant(c.latestAiDecision)}>
                        {c.latestAiDecision || 'Pending'}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 font-mono text-[11px] text-muted-foreground">{c.lastLoginAtIst}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ==================== 3. SESSIONS TAB ==================== */
export function AdminSessionsTab({
  sessions,
}: {
  sessions: AdminOverviewAnalyticsPayload['sessions'];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">User &amp; Partner Sessions ({sessions.length})</CardTitle>
        <CardDescription>
          Session start/end timestamps in Asia/Kolkata (IST), durations, and failed login counts.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div className="border border-border rounded-xl overflow-hidden">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="px-4">Account</TableHead>
                <TableHead className="px-4">Role</TableHead>
                <TableHead className="px-4">Status</TableHead>
                <TableHead className="px-4">Login (IST)</TableHead>
                <TableHead className="px-4">Logout (IST)</TableHead>
                <TableHead className="px-4">Duration</TableHead>
                <TableHead className="px-4">Failed Logins</TableHead>
                <TableHead className="px-4">IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.sessionId}>
                  <TableCell className="px-4">
                    <div className="font-semibold text-foreground">{s.name}</div>
                    <div className="text-muted-foreground">{s.email}</div>
                  </TableCell>
                  <TableCell className="px-4 uppercase font-mono text-primary">{s.role}</TableCell>
                  <TableCell className="px-4">
                    <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>
                      {s.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 font-mono text-[11px] text-slate-200">{s.loginAtIst}</TableCell>
                  <TableCell className="px-4 font-mono text-[11px] text-muted-foreground">{s.logoutAtIst}</TableCell>
                  <TableCell className="px-4 font-mono tabular-nums text-primary">{formatSec(s.durationSec)}</TableCell>
                  <TableCell className="px-4 font-mono tabular-nums text-rose-300">{s.failedAttempts}</TableCell>
                  <TableCell className="px-4 font-mono text-[11px] text-muted-foreground">{s.ip}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ==================== 4. ACTIVITY TAB ==================== */
export function AdminActivityTab({
  activity,
  onOpenCandidate,
}: {
  activity: AdminOverviewAnalyticsPayload['activity'];
  onOpenCandidate: (authId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activity;
    return activity.filter((a) => JSON.stringify(a).toLowerCase().includes(q));
  }, [activity, search]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" /> Audit Activity Log ({filtered.length})
          </CardTitle>
          <CardDescription className="mt-1">
            Every registration, sign-in, upload, verification, interview, AI decision, and admin action in IST.
          </CardDescription>
        </div>
        <div className="relative text-xs">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter activity..."
            className="pl-9 w-52 text-xs"
          />
        </div>
      </CardHeader>

      <CardContent>
        <div className="border border-border rounded-xl overflow-hidden">
          <Table>
            <TableHeader className="bg-background">
              <TableRow>
                <TableHead className="px-4">Time (IST)</TableHead>
                <TableHead className="px-4">Actor</TableHead>
                <TableHead className="px-4">Action</TableHead>
                <TableHead className="px-4">Company</TableHead>
                <TableHead className="px-4">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.slice(0, 120).map((a, idx) => {
                const authId = String(a.actorAuthId || a.authId || '');
                const isUser = String(a.actorRole || '') === 'user';
                return (
                  <TableRow key={String(a.id || idx)}>
                    <TableCell className="px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {String(a.atIst || formatIstDisplay(a.at as string))}
                    </TableCell>
                    <TableCell className="px-4">
                      {isUser && authId ? (
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(authId)}
                          className="font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {String(a.actorName || authId)}
                        </button>
                      ) : (
                        <span className="font-semibold text-foreground">{String(a.actorName || authId || 'System')}</span>
                      )}
                      <span className="ml-1.5 text-[10px] uppercase font-mono text-muted-foreground">
                        ({String(a.actorRole || '')})
                      </span>
                    </TableCell>
                    <TableCell className="px-4 font-mono text-primary">{String(a.action || '')}</TableCell>
                    <TableCell className="px-4 text-slate-300">{String(a.companyName || '—')}</TableCell>
                    <TableCell className="px-4 text-slate-200">{String(a.details || a.summary || '')}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ==================== 5. INTERVIEWS TAB ==================== */
export function AdminInterviewsTab({
  interviews,
  selectedInterviewId,
  onSelectInterviewId,
}: {
  interviews: AdminOverviewAnalyticsPayload['interviews'];
  selectedInterviewId: string | null;
  onSelectInterviewId: (id: string | null) => void;
}) {
  const [drawerDetail, setDrawerDetail] = useState<(InterviewRecord & { candidateName: string; scheduledAtIst: string }) | null>(null);
  const [loadingDrawer, setLoadingDrawer] = useState(false);

  const openDrawer = async (id: string) => {
    onSelectInterviewId(id);
    setLoadingDrawer(true);
    try {
      const res = await fetchAdminInterviewDetailApi(id);
      setDrawerDetail(res?.interview || null);
    } finally {
      setLoadingDrawer(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Video className="w-5 h-5 text-primary" /> All Scheduled &amp; Completed Interviews ({interviews.length})
        </CardTitle>
        <CardDescription>
          Open any interview to inspect full 8-question transcripts, evaluation rubric scores, and PDF export.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {interviews.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-10 text-center text-xs text-muted-foreground">
            No interviews scheduled yet.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="px-4">Candidate</TableHead>
                  <TableHead className="px-4">Company &amp; Role</TableHead>
                  <TableHead className="px-4">Scheduled (IST)</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4">Score</TableHead>
                  <TableHead className="px-4">AI Decision</TableHead>
                  <TableHead className="px-4 text-right">Transcript &amp; Report</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {interviews.map((iv) => (
                  <TableRow key={iv.id}>
                    <TableCell className="px-4">
                      <div className="font-semibold text-foreground">{iv.candidateName}</div>
                      <div className="text-muted-foreground">{iv.candidateEmail}</div>
                    </TableCell>
                    <TableCell className="px-4">
                      <div className="font-semibold text-foreground">{iv.companyName}</div>
                      <div className="text-muted-foreground">{iv.roleTitle} ({iv.mode})</div>
                    </TableCell>
                    <TableCell className="px-4 font-mono text-[11px] text-slate-200">{iv.scheduledAtIst}</TableCell>
                    <TableCell className="px-4">
                      <Badge variant="default">{iv.status}</Badge>
                    </TableCell>
                    <TableCell className="px-4 font-mono font-bold tabular-nums text-foreground">
                      {iv.overallScore !== null ? `${iv.overallScore}/100` : '—'}
                    </TableCell>
                    <TableCell className="px-4">
                      <Badge variant={decisionVariant(iv.aiDecision)}>
                        {iv.aiDecision || 'Pending'}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDrawer(iv.id)}
                        className="text-primary"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Report
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Sheet
        open={Boolean(selectedInterviewId)}
        onOpenChange={(open) => {
          if (!open) onSelectInterviewId(null);
        }}
      >
        <SheetContent side="right" className="max-w-3xl bg-[#0e141f] p-0 flex flex-col">
          <SheetHeader className="p-5 pr-14 border-b border-border bg-background">
            <SheetTitle>Interview Report &amp; Transcript</SheetTitle>
            {drawerDetail && (
              <SheetDescription>
                {drawerDetail.candidateName} · {drawerDetail.scheduledAtIst}
              </SheetDescription>
            )}
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {loadingDrawer || !drawerDetail ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading interview details...
              </div>
            ) : (
              <>
                <InterviewReportView interview={drawerDetail} readOnly />
                {drawerDetail.transcript.length > 0 && (
                  <Card className="p-5 space-y-3 text-xs">
                    <h4 className="font-bold text-foreground">
                      Full Conversation Transcript ({drawerDetail.transcript.length} turns)
                    </h4>
                    <div className="space-y-2">
                      {drawerDetail.transcript.map((t) => (
                        <div key={t.id} className="bg-background border border-border rounded-xl p-3">
                          <div className="flex justify-between text-[11px] mb-1">
                            <span className="font-bold text-primary">{t.speaker}</span>
                            <span className="font-mono text-muted-foreground">{formatIstDisplay(t.timestamp)}</span>
                          </div>
                          <p className="text-slate-200">{t.text}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </Card>
  );
}

/* ==================== 6. AI DECISIONS TAB ==================== */
export function AdminAiDecisionsTab({
  decisions,
  onOpenCandidate,
}: {
  decisions: AdminOverviewAnalyticsPayload['aiDecisions'];
  onOpenCandidate: (authId: string) => void;
}) {
  const [filter, setFilter] = useState<'All' | 'Shortlisted' | 'Next round' | 'Rejected'>('All');

  const filtered = useMemo(() => {
    if (filter === 'All') return decisions;
    return decisions.filter((d) => d.decision === filter);
  }, [decisions, filter]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Award className="w-5 h-5 text-primary" /> Automated AI Hiring Decisions ({decisions.length})
          </CardTitle>
          <CardDescription className="mt-1">
            Decisions are evaluated automatically by Mastra AI rules upon interview completion. Admins &amp; clients have read-only access.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['All', 'Shortlisted', 'Next round', 'Rejected'] as const).map((f) => (
            <Button
              key={f}
              type="button"
              size="sm"
              variant={filter === f ? 'default' : 'outline'}
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {filtered.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-10 text-center text-xs text-muted-foreground">
            No AI decisions recorded for this filter.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead className="px-4">Candidate</TableHead>
                  <TableHead className="px-4">Company &amp; Role</TableHead>
                  <TableHead className="px-4">Scores</TableHead>
                  <TableHead className="px-4">AI Decision</TableHead>
                  <TableHead className="px-4">Reason &amp; Rule</TableHead>
                  <TableHead className="px-4">Decided (IST)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="px-4">
                      <button
                        type="button"
                        onClick={() => onOpenCandidate(d.authId)}
                        className="font-semibold text-primary hover:underline cursor-pointer text-left"
                      >
                        {d.candidateName}
                      </button>
                      <div className="text-muted-foreground">{d.candidateEmail}</div>
                    </TableCell>
                    <TableCell className="px-4">
                      <div className="font-semibold text-foreground">{d.companyName}</div>
                      <div className="text-muted-foreground">{d.roleTitle}</div>
                    </TableCell>
                    <TableCell className="px-4 font-mono tabular-nums text-slate-200">
                      <div>Match: {d.matchScore}% (Min {d.threshold}%)</div>
                      <div>Interview: {d.interviewScore ?? '—'}/100</div>
                    </TableCell>
                    <TableCell className="px-4">
                      <Badge variant={decisionVariant(d.decision)}>{d.decision}</Badge>
                      {d.nextRound && (
                        <div className="text-[11px] text-amber-300 mt-1">
                          {d.nextRound} {d.nextRoundAtIst ? `· ${d.nextRoundAtIst}` : ''}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-4 max-w-xs space-y-1">
                      <p className="text-slate-200 leading-relaxed">{d.reason}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">{d.matchedRule}</p>
                    </TableCell>
                    <TableCell className="px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {d.decidedAtIst}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ==================== 7. COMPANIES & ROLES TAB ==================== */
export function AdminCompaniesAndRolesTab({
  companies,
  onReload,
  onCatalogUpdated,
  onNotify,
}: {
  companies: AdminOverviewAnalyticsPayload['companies'];
  onReload: () => Promise<void>;
  onCatalogUpdated?: (companies: CompanyInfo[]) => void;
  onNotify: (msg: string) => void;
}) {
  const [previewTarget, setPreviewTarget] = useState<{ company: CompanyInfo; jd: JobDescription } | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [companyId, setCompanyId] = useState(companies[0]?.id || 'tsit-digital');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [location, setLocation] = useState('Bengaluru / Remote');
  const [workMode, setWorkMode] = useState<JobDescription['workMode']>('Hybrid');
  const [employmentType, setEmploymentType] = useState<JobDescription['employmentType']>('Full-time');
  const [experienceRange, setExperienceRange] = useState('2–5 yrs');
  const [minYears, setMinYears] = useState(2);
  const [minMatchScore, setMinMatchScore] = useState(75);
  const [requiredSkillsRaw, setRequiredSkillsRaw] = useState('TypeScript, React, Node.js, SQL');
  const [preferredSkillsRaw, setPreferredSkillsRaw] = useState('AWS, Docker');
  const [summary, setSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Role title is required.');
      return;
    }
    const reqSkills = requiredSkillsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (reqSkills.length === 0) {
      setFormError('Enter at least one required skill.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await addAdminCustomRoleApi({
        companyId,
        title: title.trim(),
        department: department.trim() || 'Engineering',
        location: location.trim() || 'India / Remote',
        workMode,
        employmentType,
        experienceRange: experienceRange.trim() || '2–5 yrs',
        minYears: Number(minYears) || 2,
        minMatchScore: Number(minMatchScore) || 75,
        requiredSkills: reqSkills,
        preferredSkills: preferredSkillsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        responsibilities: [
          `Deliver production systems for ${title.trim()} using ${reqSkills.slice(0, 3).join(', ')}.`,
          'Collaborate across engineering, QA, and client delivery squads.',
        ],
        qualifications: [`${experienceRange} experience in ${reqSkills.slice(0, 2).join(' and ')}.`],
        summary: summary.trim() || `${title.trim()} opening focused on ${reqSkills.join(', ')}.`,
      });
      if (!res.ok) {
        setFormError(res.error || 'Unable to add role.');
        return;
      }
      if (res.catalog?.companies) {
        onCatalogUpdated?.(res.catalog.companies);
      }
      await onReload();
      onNotify(`Added custom role "${title.trim()}" to catalog.`);
      setTitle('');
      setSummary('');
      setAddModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-foreground">Hiring Companies &amp; Open Roles ({companies.length})</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inspect company pipelines, preview/download JDs, or publish new roles immediately into candidate matching.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setAddModalOpen(true)}
          className="rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
        >
          <Plus className="w-4 h-4" /> Add role
        </Button>
      </Card>

      <div className="space-y-4">
        {companies.map((c) => (
          <Card key={c.id} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CompanyLogo company={c} size="md" />
                <div>
                  <h3 className="text-base font-bold text-foreground">{c.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {c.industry} · {c.location} · Min Threshold:{' '}
                    <span className="font-mono text-primary">{c.minMatchScore}%</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                <Badge variant="secondary" className="text-[#38bdf8]">Matched: {c.matchedCount}</Badge>
                <Badge variant="secondary">Applied: {c.appliedCount}</Badge>
                <Badge variant="default">Interviews: {c.interviewCount}</Badge>
                <Badge variant="success">Shortlisted: {c.shortlistedCount}</Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {c.jds.map((jd) => (
                <div
                  key={jd.id}
                  className="bg-background border border-border rounded-xl p-4 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground">{jd.title}</span>
                      {jd.isCustom && <Badge variant="default">Custom</Badge>}
                    </div>
                    <div className="text-muted-foreground">
                      {jd.department} · {jd.workMode || 'Hybrid'} · Min {jd.minMatchScore}%
                    </div>
                    <p className="text-[11px] text-slate-300 line-clamp-2 pt-1">
                      {jd.requiredSkills.join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewTarget({ company: c, jd })}
                      className="flex-1"
                    >
                      <Eye className="w-3.5 h-3.5 text-primary" /> Preview JD
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        downloadJdPdf(c, jd);
                        onNotify(`Downloaded JD PDF for ${c.name} — ${jd.title}`);
                      }}
                      className="text-primary"
                      title="Download JD PDF"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {previewTarget && (
        <JdPreviewDrawer
          company={previewTarget.company}
          jd={previewTarget.jd}
          resume={null}
          alreadyApplied={false}
          onClose={() => setPreviewTarget(null)}
          onApply={() => {
            onNotify('Admin view is read-only — candidates apply from their dashboard.');
          }}
          onNotifyToast={onNotify}
        />
      )}

      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="max-w-lg text-xs">
          <DialogHeader>
            <DialogTitle>Add Open Role</DialogTitle>
            <DialogDescription>
              Publish a new open role directly into live candidate JD matching.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddRole} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Company</Label>
                <select
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="h-9 w-full rounded-lg bg-background border border-input px-3 text-xs text-foreground"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Role Title</Label>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Senior Platform Engineer"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Department</Label>
                <Input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Location</Label>
                <Input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Work Mode</Label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as JobDescription['workMode'])}
                  className="h-9 w-full rounded-lg bg-background border border-input px-3 text-xs text-foreground"
                >
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                  <option value="Onsite">Onsite</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Employment Type</Label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as JobDescription['employmentType'])}
                  className="h-9 w-full rounded-lg bg-background border border-input px-3 text-xs text-foreground"
                >
                  <option value="Full-time">Full-time</option>
                  <option value="Contract">Contract</option>
                  <option value="Trainee">Trainee</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Experience Range</Label>
                <Input
                  type="text"
                  value={experienceRange}
                  onChange={(e) => setExperienceRange(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-muted-foreground">Min Years</Label>
                <Input
                  type="number"
                  min={0}
                  max={25}
                  value={minYears}
                  onChange={(e) => setMinYears(Number(e.target.value))}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Minimum Match Score (%)</Label>
                <Input
                  type="number"
                  min={40}
                  max={95}
                  value={minMatchScore}
                  onChange={(e) => setMinMatchScore(Number(e.target.value))}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Required Skills (comma separated)</Label>
                <Input
                  type="text"
                  value={requiredSkillsRaw}
                  onChange={(e) => setRequiredSkillsRaw(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Preferred Skills (comma separated)</Label>
                <Input
                  type="text"
                  value={preferredSkillsRaw}
                  onChange={(e) => setPreferredSkillsRaw(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-muted-foreground">Role Summary</Label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe core deliverables and architecture scope..."
                  className="w-full rounded-lg bg-background border border-input px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>

            {formError && <p className="text-rose-300">{formError}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? 'Publishing...' : 'Publish Role'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ==================== 8. SETTINGS TAB ==================== */
export function AdminSettingsTab({
  data,
  onForceLogout,
  onNotify,
}: {
  data: AdminOverviewAnalyticsPayload;
  onForceLogout: () => void;
  onNotify: (msg: string) => void;
}) {
  const [revoking, setRevoking] = useState(false);

  const handleSignOutAll = async () => {
    setRevoking(true);
    try {
      const res = await signOutAllSessionsApi();
      if (!res.ok) {
        onNotify(res.error || 'Failed to revoke active sessions.');
        return;
      }
      onForceLogout();
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-7 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-bold text-foreground">Fixed Automated AI Decision Rules (Read-Only)</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Rules Version: <span className="font-mono text-primary">{data.rulesConfig.rulesVersion}</span> · Enforced identically on server &amp; Convex audit log.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-background border border-border rounded-xl p-3">
            <div className="text-muted-foreground">Shortlist Score</div>
            <div className="text-lg font-bold font-mono text-emerald-300">
              &ge; {data.rulesConfig.thresholds.minInterviewShortlist}%
            </div>
          </div>
          <div className="bg-background border border-border rounded-xl p-3">
            <div className="text-muted-foreground">Next Round Band</div>
            <div className="text-lg font-bold font-mono text-amber-300">
              {data.rulesConfig.thresholds.minInterviewNextRound}–74%
            </div>
          </div>
          <div className="bg-background border border-border rounded-xl p-3">
            <div className="text-muted-foreground">Lockout Policy</div>
            <div className="text-lg font-bold font-mono text-foreground">
              {data.rulesConfig.thresholds.loginLockoutMaxAttempts} fails / 15m
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-2 text-xs">
          <div className="font-semibold text-foreground">Next Round Progression Order</div>
          <div className="flex flex-wrap items-center gap-2">
            {data.rulesConfig.nextRoundSequence.map((step, i) => (
              <Badge key={step} variant="secondary" className="px-2.5 py-1">
                {i + 1}. {step}
              </Badge>
            ))}
          </div>
        </div>

        <ul className="space-y-2 pt-2 text-xs text-slate-300 list-disc list-inside">
          {data.rulesConfig.rulesSummary.map((rule, idx) => (
            <li key={idx} className="leading-relaxed">{rule}</li>
          ))}
        </ul>
      </Card>

      <div className="lg:col-span-5 space-y-5">
        <Card className="p-6 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Convex Persistence Status
            </h3>
            <Badge variant={data.convexConnected ? 'success' : 'warning'}>
              {data.convexConnected ? 'Connected' : 'Local Sync Mode'}
            </Badge>
          </div>
          <p className="text-muted-foreground leading-relaxed">
            {data.convexConnected
              ? 'Server-side ConvexHttpClient writes are live and synchronized across all 17 tables.'
              : data.convexReason || 'Using server store with automatic Convex sync when deployment credentials are present.'}
          </p>
        </Card>

        <Card className="border-rose-500/30 p-6 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" /> Session Security Control
          </h3>
          <p className="text-muted-foreground leading-relaxed">
            Immediately invalidate every active user, client, and admin session cookie across the workspace. Everyone (including you) will be required to sign in again.
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={revoking}
            onClick={handleSignOutAll}
            className="w-full h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-200"
          >
            {revoking ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            Sign out of all sessions
          </Button>
        </Card>
      </div>
    </div>
  );
}
