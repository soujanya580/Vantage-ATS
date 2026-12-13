'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { HIRING_COMPANIES } from '../data/companies';
import { convexRefs, formatIstDisplay, useHasConvexProvider } from '../lib/convexClient';
import { fetchAdminDataExplorerApi } from '../lib/storage';
import { AdminTableName } from '../types/ats';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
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
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

const TABLE_METADATA: Array<{ id: AdminTableName; label: string }> = [
  { id: 'profiles', label: 'profiles' },
  { id: 'authEvents', label: 'authEvents' },
  { id: 'applications', label: 'applications' },
  { id: 'matchResults', label: 'matchResults' },
  { id: 'interviews', label: 'interviews' },
  { id: 'verificationReports', label: 'verificationReports' },
  { id: 'aiDecisions', label: 'aiDecisions' },
  { id: 'clientNotifications', label: 'clientNotifications' },
  { id: 'activityLog', label: 'activityLog' },
  { id: 'companies', label: 'companies' },
  { id: 'jobs', label: 'jobs' },
  { id: 'candidates', label: 'candidates' },
  { id: 'mail', label: 'mail' },
  { id: 'drive', label: 'drive' },
  { id: 'docs', label: 'docs' },
  { id: 'githubCache', label: 'githubCache' },
  { id: 'linkedinProfiles', label: 'linkedinProfiles' },
];

const QUICK_VIEWS: Array<{ id: string; label: string; table: AdminTableName }> = [
  { id: 'registrations', label: 'Registrations', table: 'profiles' },
  { id: 'auth', label: 'Logins and logouts', table: 'authEvents' },
  { id: 'matches', label: 'Matches', table: 'matchResults' },
  { id: 'interviews', label: 'Interviews', table: 'interviews' },
  { id: 'decisions', label: 'AI decisions', table: 'aiDecisions' },
  { id: 'verification', label: 'Verification', table: 'verificationReports' },
];

const FRIENDLY_LABELS: Record<string, string> = {
  authId: 'Auth ID',
  userAuthId: 'User ID',
  actorAuthId: 'Actor ID',
  name: 'Name',
  candidateName: 'Candidate',
  candidateEmail: 'Email',
  email: 'Email',
  role: 'Role',
  actorRole: 'Actor Role',
  roleTitle: 'Job Role',
  title: 'Title',
  companyName: 'Company',
  companyId: 'Company ID',
  approvalStatus: 'Approval Status',
  approved: 'Approved',
  registeredAt: 'Registered (IST)',
  registeredAtIst: 'Registered (IST)',
  lastLoginAt: 'Last Login (IST)',
  lastLoginAtIst: 'Last Login (IST)',
  lastLogoutAt: 'Last Logout (IST)',
  lastLogoutAtIst: 'Last Logout (IST)',
  loginCount: 'Logins',
  event: 'Event',
  eventType: 'Event',
  at: 'Time (IST)',
  atIst: 'Time (IST)',
  sessionId: 'Session ID',
  sessionDurationMs: 'Session Duration',
  applicationId: 'Application ID',
  candidateId: 'Candidate ID',
  jobId: 'Job ID',
  jdId: 'Job ID',
  status: 'Status',
  matchScore: 'Match Score',
  score: 'Score',
  threshold: 'Threshold',
  minMatchScore: 'Threshold',
  matched: 'Matched',
  matchedSkills: 'Matched Skills',
  missingSkills: 'Missing Skills',
  evaluatedAt: 'Evaluated (IST)',
  evaluatedAtIst: 'Evaluated (IST)',
  interviewId: 'Interview ID',
  mode: 'Mode',
  scheduledAt: 'Scheduled (IST)',
  scheduledAtIst: 'Scheduled (IST)',
  scheduledDate: 'Date',
  startTime: 'Start',
  durationMin: 'Duration (m)',
  overallScore: 'Interview Score',
  recommendation: 'Recommendation',
  recommendationReason: 'Reason',
  source: 'Source',
  url: 'URL',
  evidence: 'Evidence',
  reason: 'Reason',
  coveragePercent: 'Coverage %',
  checkedAt: 'Checked (IST)',
  checkedAtIst: 'Checked (IST)',
  action: 'Action',
  entityType: 'Entity',
  entityId: 'Entity ID',
  details: 'Details',
  summary: 'Summary',
  createdAt: 'Created (IST)',
  createdAtIst: 'Created (IST)',
  appliedAt: 'Applied (IST)',
  appliedAtIst: 'Applied (IST)',
  parsedAt: 'Parsed (IST)',
  parsedAtIst: 'Parsed (IST)',
  updatedAt: 'Updated (IST)',
  updatedAtIst: 'Updated (IST)',
  sourceFileName: 'Resume File',
  overallVerdict: 'Verdict',
  publicRepos: 'Public Repos',
  totalContributions: 'Contributions',
  nameSlugMatch: 'Slug Match',
  decision: 'AI Decision',
  matchedRule: 'Rule Applied',
  rulesVersion: 'Rules Version',
  nextRound: 'Next Round',
  nextRoundAtIst: 'Next Round (IST)',
  decidedAtIst: 'Decided (IST)',
  decidedByAgent: 'Agent',
  read: 'Read',
};

const PREFERRED_COLUMNS: Record<AdminTableName, string[]> = {
  profiles: ['name', 'email', 'role', 'companyName', 'approvalStatus', 'loginCount', 'lastLoginAtIst', 'registeredAtIst'],
  authEvents: ['event', 'name', 'email', 'role', 'companyName', 'sessionDurationMs', 'atIst', 'details'],
  applications: ['candidateName', 'companyName', 'roleTitle', 'matchScore', 'status', 'aiDecision', 'interviewScore', 'appliedAtIst'],
  matchResults: ['candidateName', 'companyName', 'roleTitle', 'score', 'threshold', 'matched', 'matchedSkills', 'evaluatedAtIst'],
  interviews: ['companyName', 'roleTitle', 'mode', 'status', 'scheduledAtIst', 'overallScore', 'recommendation', 'recommendationReason'],
  verificationReports: ['candidateName', 'source', 'status', 'coveragePercent', 'evidence', 'reason', 'checkedAtIst'],
  aiDecisions: ['candidateName', 'companyName', 'roleTitle', 'matchScore', 'interviewScore', 'decision', 'nextRound', 'decidedAtIst'],
  clientNotifications: ['companyName', 'candidateName', 'roleTitle', 'decision', 'nextRoundAtIst', 'read', 'createdAtIst'],
  activityLog: ['actorName', 'actorRole', 'action', 'entityType', 'companyName', 'details', 'atIst'],
  companies: ['companyId', 'name', 'industry', 'location', 'openRoles', 'minMatchScore'],
  jobs: ['jdId', 'companyName', 'title', 'department', 'workMode', 'experienceRange', 'minMatchScore'],
  candidates: ['candidateId', 'name', 'email', 'currentTitle', 'yearsOfExperience', 'sourceFileName', 'parsedAtIst'],
  mail: ['mailId', 'authId', 'tab', 'fromEmail', 'subject', 'hasAttachment', 'imported'],
  drive: ['driveId', 'authId', 'fileName', 'folder', 'sizeLabel', 'imported'],
  docs: ['docId', 'authId', 'title', 'imported', 'updatedAt'],
  githubCache: ['username', 'authId', 'status', 'publicRepos', 'totalContributions', 'coveragePercent', 'fetchedAtIst'],
  linkedinProfiles: ['authId', 'handle', 'status', 'nameSlugMatch', 'profileUrl', 'verifiedAtIst'],
};

const PAGE_SIZE = 25;

function isSensitiveKey(key: string): boolean {
  return /(password|token|secret|hash|salt|servicekey)/i.test(key);
}

function maskClientRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (isSensitiveKey(k)) {
      out[k] = '••••••••';
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === 'object' ? maskClientRow(item as Record<string, unknown>) : item
      );
    } else if (v && typeof v === 'object') {
      out[k] = maskClientRow(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function formatCellValue(key: string, val: unknown): string {
  if (isSensitiveKey(key)) return '••••••••';
  if (val === null || val === undefined || val === '') return '—';
  if (key === 'sessionDurationMs' && typeof val === 'number') {
    return formatDurationMs(val);
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (/Ms$/.test(key) && val > 1_000_000_000_000) {
      return formatIstDisplay(val);
    }
    return String(val);
  }
  if (Array.isArray(val)) return val.slice(0, 5).join(', ') || '[]';
  if (typeof val === 'object') return JSON.stringify(val);
  if (
    typeof val === 'string' &&
    (/(At|For|at)$/i.test(key) || /^\d{4}-\d{2}-\d{2}T/.test(val)) &&
    !key.endsWith('Ist')
  ) {
    return formatIstDisplay(val);
  }
  return String(val);
}

function escapeCsvField(input: string): string {
  if (/[",\n\r]/.test(input)) {
    return `"${input.replace(/"/g, '""')}"`;
  }
  return input;
}

function getStatusBadgeVariant(
  key: string,
  val: unknown
): 'success' | 'destructive' | 'warning' | 'default' | null {
  if (typeof val !== 'string') return null;
  if (
    ![
      'status',
      'approvalStatus',
      'event',
      'eventType',
      'overallVerdict',
      'verdict',
      'recommendation',
      'decision',
      'aiDecision',
    ].includes(key)
  ) {
    return null;
  }
  const v = val.toLowerCase();
  if (
    [
      'verified',
      'profile pdf verified',
      'approved',
      'completed',
      'strong',
      'matched',
      'shortlisted',
      'client_approved',
      'login',
    ].includes(v)
  ) {
    return 'success';
  }
  if (
    [
      'rejected',
      'cancelled',
      'missed',
      'login_failed',
      'client_rejected',
      'unverifiable',
      'mismatch found',
      'invalid link',
      'needs improvement',
    ].includes(v)
  ) {
    return 'destructive';
  }
  if (
    ['pending', 'scheduled', 'next round', 'partially verified', 'link found not checked'].includes(
      v
    )
  ) {
    return 'warning';
  }
  return 'default';
}

function isMonospaceNumericCol(key: string, val: unknown): boolean {
  return (
    typeof val === 'number' ||
    [
      'score',
      'matchScore',
      'threshold',
      'minMatchScore',
      'overallScore',
      'coveragePercent',
      'loginCount',
      'sessionDurationMs',
    ].includes(key)
  );
}

// Live Convex subscription child rendered ONLY inside an active <ConvexProvider>
function LiveConvexTableBridge({
  callerAuthId,
  activeTable,
  onCounts,
  onRows,
}: {
  callerAuthId: string;
  activeTable: AdminTableName;
  onCounts: (counts: Record<string, number>) => void;
  onRows: (rows: Array<Record<string, unknown>>) => void;
}) {
  const liveCounts = useQuery(convexRefs.adminGetTableCounts, { callerAuthId });
  const liveRows = useQuery(convexRefs.adminGetTableRows, {
    callerAuthId,
    table: activeTable,
  });

  useEffect(() => {
    if (liveCounts) {
      onCounts(liveCounts);
    }
  }, [liveCounts, onCounts]);

  useEffect(() => {
    if (liveRows) {
      onRows(liveRows.map((r) => maskClientRow(r)));
    }
  }, [liveRows, onRows]);

  return null;
}

export function AdminDataExplorer({
  callerAuthId,
  onBackToConsole,
  embedded = false,
}: {
  callerAuthId: string;
  onBackToConsole?: () => void;
  embedded?: boolean;
}) {
  const hasConvexProvider = useHasConvexProvider();
  const [activeTable, setActiveTable] = useState<AdminTableName>('profiles');
  const [counts, setCounts] = useState<Record<AdminTableName, number>>({
    profiles: 0,
    authEvents: 0,
    applications: 0,
    matchResults: 0,
    interviews: 0,
    verificationReports: 0,
    aiDecisions: 0,
    clientNotifications: 0,
    activityLog: 0,
    companies: 0,
    jobs: 0,
    candidates: 0,
    mail: 0,
    drive: 0,
    docs: 0,
    githubCache: 0,
    linkedinProfiles: 0,
  });
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [companyFilter, setCompanyFilter] = useState('All');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selectedRow, setSelectedRow] = useState<Record<string, unknown> | null>(null);
  const [drawerTab, setDrawerTab] = useState<'fields' | 'json'>('fields');

  const loadTable = useCallback(async (table: AdminTableName) => {
    setLoading(true);
    try {
      const res = await fetchAdminDataExplorerApi(table);
      if (res) {
        setCounts(res.counts);
        setRows(res.rows.map((r) => maskClientRow(r)));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPage(1);
    setSearchQuery('');
    setRoleFilter('All');
    setStatusFilter('All');
    setCompanyFilter('All');
    setSortCol('');
    setSelectedRow(null);
    loadTable(activeTable);
  }, [activeTable, loadTable]);

  const handleLiveCounts = useCallback((next: Record<string, number>) => {
    setCounts((prev) => ({ ...prev, ...next }));
  }, []);

  const handleLiveRows = useCallback((nextRows: Array<Record<string, unknown>>) => {
    setRows(nextRows);
    setLoading(false);
  }, []);

  const columns = useMemo(() => {
    const preferred = PREFERRED_COLUMNS[activeTable] || [];
    if (rows.length === 0) return preferred;
    const available = new Set<string>();
    for (const r of rows.slice(0, 10)) {
      for (const k of Object.keys(r)) {
        if (k === '_id' || k === '_creationTime' || isSensitiveKey(k)) continue;
        available.add(k);
      }
    }
    const ordered: string[] = [];
    for (const col of preferred) {
      if (available.has(col)) ordered.push(col);
    }
    for (const col of available) {
      if (!ordered.includes(col) && ordered.length < 8) {
        ordered.push(col);
      }
    }
    return ordered.slice(0, 8);
  }, [activeTable, rows]);

  const distinctRoles = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) {
      if (typeof r.role === 'string' && r.role) s.add(r.role);
      if (typeof r.roleTitle === 'string' && r.roleTitle) s.add(r.roleTitle);
      if (typeof r.actorRole === 'string' && r.actorRole) s.add(r.actorRole);
    }
    return Array.from(s).sort();
  }, [rows]);

  const distinctStatuses = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) {
      for (const field of [
        'status',
        'approvalStatus',
        'event',
        'eventType',
        'overallVerdict',
        'verdict',
        'action',
        'source',
      ]) {
        const val = r[field];
        if (typeof val === 'string' && val) s.add(val);
      }
    }
    return Array.from(s).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (roleFilter !== 'All') {
        const rowRole = String(row.role || row.roleTitle || row.actorRole || '');
        if (rowRole !== roleFilter) return false;
      }
      if (statusFilter !== 'All') {
        const hits = [
          row.status,
          row.approvalStatus,
          row.event,
          row.eventType,
          row.overallVerdict,
          row.verdict,
          row.action,
          row.source,
        ].some((v) => String(v || '') === statusFilter);
        if (!hits) return false;
      }
      if (companyFilter !== 'All') {
        const rowComp = String(row.companyName || row.targetCompanyName || row.name || '');
        if (rowComp.toLowerCase() !== companyFilter.toLowerCase()) return false;
      }
      if (dateFrom || dateTo) {
        const dateCandidate = String(
          row.at ||
            row.registeredAt ||
            row.createdAt ||
            row.appliedAt ||
            row.evaluatedAt ||
            row.checkedAt ||
            row.scheduledAt ||
            row.parsedAt ||
            row.updatedAt ||
            row.scheduledDate ||
            ''
        );
        const ymd = dateCandidate.slice(0, 10);
        if (dateFrom && ymd && ymd < dateFrom) return false;
        if (dateTo && ymd && ymd > dateTo) return false;
      }
      if (q) {
        const serialized = JSON.stringify(row).toLowerCase();
        if (!serialized.includes(q)) return false;
      }
      return true;
    });

    if (sortCol) {
      list.sort((a, b) => {
        const na = Number(a[sortCol]);
        const nb = Number(b[sortCol]);
        if (
          !Number.isNaN(na) &&
          !Number.isNaN(nb) &&
          typeof a[sortCol] === 'number' &&
          typeof b[sortCol] === 'number'
        ) {
          return sortDir === 'asc' ? na - nb : nb - na;
        }
        const va = formatCellValue(sortCol, a[sortCol]);
        const vb = formatCellValue(sortCol, b[sortCol]);
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }
    return list;
  }, [
    companyFilter,
    dateFrom,
    dateTo,
    roleFilter,
    rows,
    searchQuery,
    sortCol,
    sortDir,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  const handleExportCsv = () => {
    const allKeys =
      filteredRows.length > 0
        ? Array.from(new Set(filteredRows.flatMap((r) => Object.keys(r)))).filter(
            (k) => !isSensitiveKey(k)
          )
        : columns;
    if (allKeys.length === 0) return;

    const lines = [
      allKeys.map((k) => escapeCsvField(FRIENDLY_LABELS[k] || k)).join(','),
      ...filteredRows.map((row) =>
        allKeys.map((k) => escapeCsvField(formatCellValue(k, row[k]))).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vantage_ats_${activeTable}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-6">
      {hasConvexProvider && callerAuthId && (
        <LiveConvexTableBridge
          callerAuthId={callerAuthId}
          activeTable={activeTable}
          onCounts={handleLiveCounts}
          onRows={handleLiveRows}
        />
      )}

      {/* Header */}
      <Card>
        <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-foreground">Convex Data Explorer</h1>
                {hasConvexProvider && (
                  <Badge variant="default" className="text-[10px]">
                    Live Sync
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Admin-only live record browser across all {TABLE_METADATA.length} tables · Secrets masked · Asia/Kolkata (IST)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!embedded && onBackToConsole && (
              <Button type="button" variant="outline" size="sm" onClick={onBackToConsole}>
                Back to Admin Console
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => loadTable(activeTable)}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-primary ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Quick Views */}
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_VIEWS.map((qv) => {
          const active = activeTable === qv.table;
          return (
            <Button
              key={qv.id}
              type="button"
              variant={active ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setActiveTable(qv.table)}
              className={`rounded-xl ${
                active ? 'bg-primary/20 border-primary text-foreground' : ''
              }`}
            >
              {qv.label}
              <span className="font-mono tabular-nums text-primary ml-1">
                ({counts[qv.table] ?? 0})
              </span>
            </Button>
          );
        })}
      </div>

      {/* Main Layout: Left Sidebar + Right Data Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-3 p-4 space-y-1">
          <div className="px-2 pb-2 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
            Tables ({TABLE_METADATA.length})
          </div>
          {TABLE_METADATA.map((tbl) => {
            const active = activeTable === tbl.id;
            return (
              <button
                key={tbl.id}
                type="button"
                onClick={() => setActiveTable(tbl.id)}
                className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary/25 border border-primary/60 text-foreground font-semibold'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground border border-transparent'
                }`}
              >
                <span className="font-mono truncate">{tbl.label}</span>
                <span className="font-mono tabular-nums text-[11px] text-primary">
                  {counts[tbl.id] ?? 0}
                </span>
              </button>
            );
          })}
        </Card>

        {/* Right Table & Filters */}
        <Card className="lg:col-span-9">
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={`Search ${activeTable}...`}
                  className="pl-9 text-xs"
                />
              </div>

              <Input
                type="date"
                aria-label="Date from"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="text-xs px-2.5"
              />
              <Input
                type="date"
                aria-label="Date to"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="text-xs px-2.5"
              />

              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All roles</option>
                {distinctRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All statuses</option>
                {distinctStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Company filter:</span>
                <select
                  aria-label="Filter by company"
                  value={companyFilter}
                  onChange={(e) => {
                    setCompanyFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
                >
                  <option value="All">All companies</option>
                  {HIRING_COMPANIES.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-muted-foreground tabular-nums">
                Showing {pagedRows.length} of {filteredRows.length} row(s)
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                Loading {activeTable}...
              </div>
            ) : pagedRows.length === 0 ? (
              <div className="border border-dashed border-border rounded-xl p-10 text-center text-sm text-muted-foreground">
                No rows yet
              </div>
            ) : (
              <div className="border border-border rounded-xl overflow-hidden">
                <Table>
                  <TableHeader className="bg-background">
                    <TableRow>
                      {columns.map((col) => (
                        <TableHead key={col} className="whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort(col)}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            {FRIENDLY_LABELS[col] || col}
                            <ArrowDownUp className="w-3 h-3 opacity-60" />
                          </button>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedRows.map((row, idx) => (
                      <TableRow
                        key={String(
                          row._id ||
                            row.id ||
                            row.eventId ||
                            row.logId ||
                            row.matchId ||
                            row.applicationId ||
                            row.interviewId ||
                            row.reportId ||
                            row.authId ||
                            idx
                        )}
                        onClick={() => {
                          setSelectedRow(maskClientRow(row));
                          setDrawerTab('fields');
                        }}
                        className="cursor-pointer"
                      >
                        {columns.map((col) => {
                          const formatted = formatCellValue(col, row[col]);
                          const badgeVar = getStatusBadgeVariant(col, row[col]);
                          const monoNumeric = isMonospaceNumericCol(col, row[col]);
                          return (
                            <TableCell
                              key={col}
                              className={`text-slate-200 max-w-[220px] truncate ${
                                monoNumeric
                                  ? 'font-mono tabular-nums text-primary font-semibold'
                                  : ''
                              }`}
                              title={formatted}
                            >
                              {badgeVar ? (
                                <Badge variant={badgeVar}>{formatted}</Badge>
                              ) : (
                                formatted
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Pagination (25 rows/page) */}
            {filteredRows.length > PAGE_SIZE && (
              <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row Detail Sheet (Fields + JSON view, sensitive keys masked) */}
      <Sheet open={Boolean(selectedRow)} onOpenChange={(open) => !open && setSelectedRow(null)}>
        <SheetContent side="right" className="max-w-xl p-0 flex flex-col">
          <SheetHeader className="p-5 border-b border-border bg-background pr-14">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-primary">{activeTable}</div>
                <SheetTitle className="text-base">Record Details</SheetTitle>
                <SheetDescription>Sensitive credentials are masked automatically.</SheetDescription>
              </div>
              <Tabs
                value={drawerTab}
                onValueChange={(v) => setDrawerTab(v as 'fields' | 'json')}
              >
                <TabsList className="h-8">
                  <TabsTrigger value="fields" className="text-xs px-2.5 py-1">
                    Fields
                  </TabsTrigger>
                  <TabsTrigger value="json" className="text-xs px-2.5 py-1">
                    JSON
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </SheetHeader>

          {selectedRow && (
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {drawerTab === 'json' ? (
                <pre className="bg-background border border-border rounded-xl p-4 text-xs font-mono text-slate-200 whitespace-pre-wrap break-all">
                  {JSON.stringify(maskClientRow(selectedRow), null, 2)}
                </pre>
              ) : (
                <div className="space-y-2 text-xs">
                  {Object.entries(maskClientRow(selectedRow)).map(([k, v]) => (
                    <div
                      key={k}
                      className="bg-card border border-border rounded-lg p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {FRIENDLY_LABELS[k] || k}
                        </span>
                        <span className="font-mono text-[10px] text-primary">{k}</span>
                      </div>
                      <div className="text-slate-200 break-words whitespace-pre-wrap">
                        {typeof v === 'object' && v !== null
                          ? JSON.stringify(v, null, 2)
                          : formatCellValue(k, v)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
