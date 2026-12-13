'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Radio,
  ShieldCheck,
  Table2,
  Users,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { formatIstDisplay } from '../../lib/convexClient';
import { AdminOverviewAnalyticsPayload } from '../../lib/storage';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

const COLORS = {
  teal: '#14b8a6',
  emerald: '#10b981',
  amber: '#f59e0b',
  sky: '#38bdf8',
  slate: '#94a3b8',
  rose: '#f43f5e',
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const DECISION_COLOR_MAP: Record<string, string> = {
  Shortlisted: COLORS.emerald,
  'Next round': COLORS.amber,
  Rejected: COLORS.rose,
  Pending: COLORS.sky,
};

function ChartCard({
  title,
  subtitle,
  showTable,
  onToggleTable,
  children,
  tableContent,
}: {
  title: string;
  subtitle: string;
  showTable: boolean;
  onToggleTable: () => void;
  children: React.ReactNode;
  tableContent: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-4">
        <div className="space-y-1">
          <CardTitle className="text-sm">{title}</CardTitle>
          <CardDescription className="text-[11px]">{subtitle}</CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onToggleTable}
          className="text-[11px] h-8 shrink-0"
        >
          {showTable ? <BarChart3 className="w-3.5 h-3.5 text-primary" /> : <Table2 className="w-3.5 h-3.5 text-primary" />}
          {showTable ? 'View chart' : 'View table'}
        </Button>
      </CardHeader>
      <CardContent>
        {showTable ? (
          <div className="max-h-64 overflow-y-auto border border-border rounded-xl">{tableContent}</div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

export function AdminOverviewTab({
  data,
  range,
  onChangeRange,
  onOpenCandidate,
  onOpenInterview,
  onJumpTab,
}: {
  data: AdminOverviewAnalyticsPayload;
  range: '7d' | '30d' | '90d' | 'all';
  onChangeRange: (r: '7d' | '30d' | '90d' | 'all') => void;
  onOpenCandidate: (authId: string) => void;
  onOpenInterview: (interviewId: string) => void;
  onJumpTab: (tab: string) => void;
}) {
  const [tableView, setTableView] = useState<Record<string, boolean>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleTable = (id: string) =>
    setTableView((prev) => ({ ...prev, [id]: !prev[id] }));

  const { kpis, charts, liveActivityFeed } = data;

  const pieData = [
    { name: 'Shortlisted', value: charts.decisionCounts.Shortlisted, color: COLORS.emerald },
    { name: 'Next round', value: charts.decisionCounts['Next round'], color: COLORS.amber },
    { name: 'Rejected', value: charts.decisionCounts.Rejected, color: COLORS.rose },
  ];

  const maxHeatmapVal = Math.max(
    1,
    ...charts.activityHeatmap.flatMap((row) => row)
  );

  const tooltipStyle = {
    backgroundColor: '#0b0f17',
    border: '1px solid #222d40',
    borderRadius: '10px',
    fontSize: '12px',
    color: '#eef2f6',
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Filter */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-foreground">Platform Analytics &amp; Operations Overview</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live metrics computed from verified server &amp; Convex records · Times shown in Asia/Kolkata (IST)
          </p>
        </div>

        <Tabs value={range} onValueChange={(v) => onChangeRange(v as '7d' | '30d' | '90d' | 'all')}>
          <TabsList className="bg-background border border-border">
            {(['7d', '30d', '90d', 'all'] as const).map((r) => (
              <TabsTrigger key={r} value={r} className="text-xs">
                {r === 'all' ? 'All time' : r.toUpperCase()}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </Card>

      {/* 9 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
        {[
          { label: 'Candidates', val: kpis.totalUsers, icon: Users, accent: 'text-primary', tab: 'candidates' },
          { label: 'Partner Clients', val: kpis.totalClients, icon: Building2, accent: 'text-[#38bdf8]', tab: 'clients' },
          {
            label: 'Pending Approvals',
            val: kpis.pendingClients,
            icon: Clock,
            accent: kpis.pendingClients > 0 ? 'text-amber-300' : 'text-muted-foreground',
            tab: 'clients',
          },
          { label: 'Sessions (24h)', val: kpis.activeSessions24h, icon: Radio, accent: 'text-emerald-300', tab: 'sessions' },
          { label: 'Resumes Uploaded', val: kpis.resumesUploaded, icon: FileText, accent: 'text-primary', tab: 'candidates' },
          { label: 'Verified Profiles', val: kpis.verifiedProfiles, icon: ShieldCheck, accent: 'text-emerald-300', tab: 'candidates' },
          { label: 'Total Interviews', val: kpis.interviewsTotal, icon: Video, accent: 'text-[#38bdf8]', tab: 'interviews' },
          { label: 'Completed Interviews', val: kpis.interviewsCompleted, icon: CheckCircle2, accent: 'text-emerald-300', tab: 'interviews' },
          { label: 'AI Decisions', val: kpis.aiDecisionsTotal, icon: Award, accent: 'text-primary', tab: 'ai-decisions' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onJumpTab(card.tab)}
              className="text-left bg-card hover:bg-secondary border border-border rounded-2xl p-4 space-y-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="truncate">{card.label}</span>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${card.accent}`} />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-foreground">
                {card.val}
              </div>
            </button>
          );
        })}
      </div>

      {/* 8 Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Daily Registrations */}
        <ChartCard
          title="1. Daily Registrations"
          subtitle="Candidate vs Partner Client sign-ups by day (IST)"
          showTable={Boolean(tableView.c1)}
          onToggleTable={() => toggleTable('c1')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Candidates</TableHead>
                  <TableHead>Clients</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.registrationsSeries.map((r) => (
                  <TableRow key={r.dayKey}>
                    <TableCell className="text-foreground">{r.date}</TableCell>
                    <TableCell className="font-mono tabular-nums text-primary">{r.users}</TableCell>
                    <TableCell className="font-mono tabular-nums text-[#38bdf8]">{r.clients}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.registrationsSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="users" name="Candidates" fill={COLORS.teal} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="clients" name="Partner Clients" fill={COLORS.sky} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        {/* Chart 2: Logins, Logouts & Failed Logins */}
        <ChartCard
          title="2. Logins, Logouts & Failed Attempts"
          subtitle="Authentication events tracked in Better Auth + Convex"
          showTable={Boolean(tableView.c2)}
          onToggleTable={() => toggleTable('c2')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Logins</TableHead>
                  <TableHead>Logouts</TableHead>
                  <TableHead>Failed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.loginsSeries.map((r) => (
                  <TableRow key={r.dayKey}>
                    <TableCell className="text-foreground">{r.date}</TableCell>
                    <TableCell className="font-mono tabular-nums text-emerald-300">{r.logins}</TableCell>
                    <TableCell className="font-mono tabular-nums text-muted-foreground">{r.logouts}</TableCell>
                    <TableCell className="font-mono tabular-nums text-rose-300">{r.failedLogins}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.loginsSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="logins" name="Logins" stroke={COLORS.emerald} strokeWidth={2} dot={{ r: 2.5 }} />
                  <Line type="monotone" dataKey="logouts" name="Logouts" stroke={COLORS.slate} strokeWidth={2} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="failedLogins" name="Failed Logins" stroke={COLORS.rose} strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        {/* Chart 3: Activity Heatmap */}
        <ChartCard
          title="3. Activity by Day & Hour (IST)"
          subtitle="Hourly event density across Asia/Kolkata timezone"
          showTable={Boolean(tableView.c3)}
          onToggleTable={() => toggleTable('c3')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead>Total Events</TableHead>
                  <TableHead>Peak Hour (IST)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.activityHeatmap.map((row, dayIdx) => {
                  const total = row.reduce((acc, v) => acc + v, 0);
                  const maxVal = Math.max(...row);
                  const peakHour = row.indexOf(maxVal);
                  return (
                    <TableRow key={WEEKDAYS[dayIdx]}>
                      <TableCell className="text-foreground font-semibold">{WEEKDAYS[dayIdx]}</TableCell>
                      <TableCell className="font-mono tabular-nums text-primary">{total}</TableCell>
                      <TableCell className="font-mono tabular-nums text-muted-foreground">
                        {total > 0 ? `${String(peakHour).padStart(2, '0')}:00 (${maxVal})` : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          }
        >
          <div className="space-y-2 pt-1 overflow-x-auto">
            <div className="min-w-[520px] space-y-1.5">
              <div className="flex items-center gap-1 pl-9 text-[10px] font-mono text-muted-foreground">
                {HOURS.map((h) => (
                  <div key={h} className="flex-1 text-center">
                    {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
                  </div>
                ))}
              </div>
              {charts.activityHeatmap.map((row, dayIdx) => (
                <div key={WEEKDAYS[dayIdx]} className="flex items-center gap-1">
                  <span className="w-8 text-[11px] font-medium text-muted-foreground shrink-0">
                    {WEEKDAYS[dayIdx]}
                  </span>
                  {row.map((val, hr) => {
                    const intensity = val === 0 ? 0 : Math.max(0.22, val / maxHeatmapVal);
                    return (
                      <div
                        key={hr}
                        title={`${WEEKDAYS[dayIdx]} ${String(hr).padStart(2, '0')}:00 IST — ${val} event(s)`}
                        className="flex-1 h-6 rounded-[4px] border border-border"
                        style={{
                          backgroundColor:
                            val === 0 ? '#0b0f17' : `rgba(20, 184, 166, ${intensity.toFixed(2)})`,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </ChartCard>

        {/* Chart 4: Candidate Funnel */}
        <ChartCard
          title="4. Candidate Pipeline Funnel"
          subtitle="Conversion from registration through interview completion"
          showTable={Boolean(tableView.c4)}
          onToggleTable={() => toggleTable('c4')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Stage</TableHead>
                  <TableHead>Candidates</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.funnel.map((row) => (
                  <TableRow key={row.stage}>
                    <TableCell className="text-foreground">{row.stage}</TableCell>
                    <TableCell className="font-mono tabular-nums text-primary">{row.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.funnel} layout="vertical" margin={{ left: 24, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" stroke="#94a3b8" fontSize={11} width={130} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Candidates" fill={COLORS.teal} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        {/* Chart 5: Match Score Histogram */}
        <ChartCard
          title="5. Match Score Distribution"
          subtitle="Candidate-to-JD match scores bucketed across score bands"
          showTable={Boolean(tableView.c5)}
          onToggleTable={() => toggleTable('c5')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Score Band</TableHead>
                  <TableHead>Evaluations</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.matchScoreHistogram.map((r) => (
                  <TableRow key={r.band}>
                    <TableCell className="font-mono text-foreground">{r.band}%</TableCell>
                    <TableCell className="font-mono tabular-nums text-[#38bdf8]">{r.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.matchScoreHistogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis dataKey="band" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Role Matches" fill={COLORS.sky} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        {/* Chart 6: AI Decisions Breakdown */}
        <ChartCard
          title="6. Automated AI Decisions Breakdown"
          subtitle="Shortlisted, Next round & Rejected totals + per-company split"
          showTable={Boolean(tableView.c6)}
          onToggleTable={() => toggleTable('c6')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Shortlisted</TableHead>
                  <TableHead>Next round</TableHead>
                  <TableHead>Rejected</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.aiDecisionsByCompany.map((r) => (
                  <TableRow key={r.company}>
                    <TableCell className="text-foreground">{r.company}</TableCell>
                    <TableCell className="font-mono tabular-nums text-emerald-300">{r.Shortlisted}</TableCell>
                    <TableCell className="font-mono tabular-nums text-amber-300">{r.NextRound}</TableCell>
                    <TableCell className="font-mono tabular-nums text-rose-300">{r.Rejected}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 h-64 items-center">
            <div className="sm:col-span-5 h-56">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '10px' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="sm:col-span-7 h-56">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.aiDecisionsByCompany.slice(0, 6)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                    <XAxis dataKey="company" stroke="#94a3b8" fontSize={10} hide />
                    <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="Shortlisted" stackId="a" fill={COLORS.emerald} />
                    <Bar dataKey="NextRound" name="Next round" stackId="a" fill={COLORS.amber} />
                    <Bar dataKey="Rejected" stackId="a" fill={COLORS.rose} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </ChartCard>

        {/* Chart 7: Interview Score vs Match Score */}
        <ChartCard
          title="7. Interview Score vs Match Score"
          subtitle="Completed interview evaluations plotted against resume match score"
          showTable={Boolean(tableView.c7)}
          onToggleTable={() => toggleTable('c7')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Candidate</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Match %</TableHead>
                  <TableHead>Interview %</TableHead>
                  <TableHead>Decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.interviewVsMatchScatter.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                      No completed interviews yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  charts.interviewVsMatchScatter.map((pt, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-foreground">{pt.candidateName}</TableCell>
                      <TableCell className="text-muted-foreground">{pt.companyName}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[#38bdf8]">{pt.matchScore}%</TableCell>
                      <TableCell className="font-mono tabular-nums text-primary">{pt.interviewScore}%</TableCell>
                      <TableCell className="text-slate-200">{pt.decision}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis
                    type="number"
                    dataKey="matchScore"
                    name="Match Score"
                    domain={[0, 100]}
                    stroke="#94a3b8"
                    fontSize={11}
                    unit="%"
                  />
                  <YAxis
                    type="number"
                    dataKey="interviewScore"
                    name="Interview Score"
                    domain={[0, 100]}
                    stroke="#94a3b8"
                    fontSize={11}
                    unit="%"
                  />
                  <ZAxis range={[64, 64]} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter name="Candidates" data={charts.interviewVsMatchScatter}>
                    {charts.interviewVsMatchScatter.map((pt, idx) => (
                      <Cell
                        key={idx}
                        fill={DECISION_COLOR_MAP[pt.decision] || COLORS.teal}
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>

        {/* Chart 8: Verification Breakdown */}
        <ChartCard
          title="8. Verification Coverage by Source"
          subtitle="GitHub, LinkedIn PDF & Portfolio verification status distribution"
          showTable={Boolean(tableView.c8)}
          onToggleTable={() => toggleTable('c8')}
          tableContent={
            <Table>
              <TableHeader className="bg-background">
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Verified</TableHead>
                  <TableHead>Partial / Link Only</TableHead>
                  <TableHead>Unverified / Mismatch</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.verificationBreakdown.map((r) => (
                  <TableRow key={r.source}>
                    <TableCell className="text-foreground font-semibold">{r.source}</TableCell>
                    <TableCell className="font-mono tabular-nums text-emerald-300">{r.Verified}</TableCell>
                    <TableCell className="font-mono tabular-nums text-amber-300">{r.PartialOrPending}</TableCell>
                    <TableCell className="font-mono tabular-nums text-rose-300">{r.UnverifiedOrMismatch}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.verificationBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222d40" />
                  <XAxis dataKey="source" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Verified" name="Verified / PDF Verified" stackId="v" fill={COLORS.emerald} />
                  <Bar dataKey="PartialOrPending" name="Link Only / Partial" stackId="v" fill={COLORS.amber} />
                  <Bar dataKey="UnverifiedOrMismatch" name="Mismatch / Invalid / Unprovided" stackId="v" fill={COLORS.rose} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>
      </div>

      {/* Live Activity Feed */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <CardTitle className="text-sm">Live Activity Feed (Latest 15 Events)</CardTitle>
          </div>
          <Button type="button" variant="link" size="sm" onClick={() => onJumpTab('activity')} className="text-xs px-0">
            View full activity log
          </Button>
        </CardHeader>

        <CardContent>
          {liveActivityFeed.length === 0 ? (
            <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-border/60 text-xs">
              {liveActivityFeed.map((item, idx) => {
                const actorAuthId = String(item.actorAuthId || item.authId || '');
                const entityType = String(item.entityType || '');
                const entityId = String(item.entityId || '');
                const actorRole = String(item.actorRole || 'user');
                const canOpenCandidate =
                  actorRole === 'user' && actorAuthId && actorAuthId !== 'unknown' && actorAuthId !== 'lockout';
                const canOpenInterview = entityType === 'interviews' && entityId;

                return (
                  <div key={String(item.id || idx)} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {String(item.actorName || actorAuthId || 'System')}
                        </span>
                        <Badge variant="default" className="font-mono text-[10px]">
                          {String(item.action || 'event')}
                        </Badge>
                        {item.companyName ? (
                          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                            <Briefcase className="w-3 h-3 text-primary" />
                            {String(item.companyName)}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-slate-300">{String(item.details || item.summary || '')}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {String(item.atIst || formatIstDisplay(item.at as string))}
                      </span>
                      {canOpenInterview ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenInterview(entityId)}
                          className="h-7 text-[11px] text-primary"
                        >
                          Interview
                        </Button>
                      ) : canOpenCandidate ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenCandidate(actorAuthId)}
                          className="h-7 text-[11px] text-primary"
                        >
                          Profile
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
