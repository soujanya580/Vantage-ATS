'use client';

import { useCallback, useEffect, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Database,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import { convexRefs, useHasConvexProvider } from '../../lib/convexClient';
import {
  AdminOverviewAnalyticsPayload,
  fetchAdminOverviewAnalyticsWithStatusApi,
} from '../../lib/storage';
import { AuthUser, CompanyInfo } from '../../types/ats';
import { AdminDataExplorer } from '../AdminDataExplorer';
import { Alert, AlertDescription } from '../ui/alert';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { AdminCandidateProfileView } from './AdminCandidateProfileView';
import { AdminOverviewTab } from './AdminOverviewTab';
import {
  AdminActivityTab,
  AdminAiDecisionsTab,
  AdminCandidatesTab,
  AdminClientsTab,
  AdminCompaniesAndRolesTab,
  AdminInterviewsTab,
  AdminSessionsTab,
  AdminSettingsTab,
} from './AdminTablesTabs';

export type AdminPortalTab =
  | 'overview'
  | 'clients'
  | 'candidates'
  | 'sessions'
  | 'activity'
  | 'interviews'
  | 'ai-decisions'
  | 'companies-roles'
  | 'data-explorer'
  | 'settings';

const SIDEBAR_ITEMS: Array<{
  id: AdminPortalTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'clients', label: 'Clients', icon: Building2 },
  { id: 'candidates', label: 'Candidates', icon: Users },
  { id: 'sessions', label: 'Sessions', icon: ShieldCheck },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'interviews', label: 'Interviews', icon: Video },
  { id: 'ai-decisions', label: 'AI decisions', icon: Award },
  { id: 'companies-roles', label: 'Companies and roles', icon: Briefcase },
  { id: 'data-explorer', label: 'Data explorer', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AdminLiveCountsBridge({
  callerAuthId,
  onCounts,
}: {
  callerAuthId: string;
  onCounts: (counts: Record<string, number>) => void;
}) {
  const counts = useQuery(convexRefs.adminGetTableCounts, { callerAuthId });
  useEffect(() => {
    if (counts) {
      onCounts(counts);
    }
  }, [counts, onCounts]);
  return null;
}

export function AdminPortalShell({
  user,
  initialTab = 'overview',
  onLogout,
  onForceLogout,
  onCatalogUpdated,
  onNotifyToast,
}: {
  user: AuthUser;
  initialTab?: AdminPortalTab;
  onLogout?: () => void;
  onForceLogout: () => void;
  onCatalogUpdated?: (companies: CompanyInfo[]) => void;
  onNotifyToast?: (msg: string) => void;
}) {
  const hasConvexProvider = useHasConvexProvider();
  const [activeTab, setActiveTab] = useState<AdminPortalTab>(initialTab);
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [data, setData] = useState<AdminOverviewAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [selectedCandidateAuthId, setSelectedCandidateAuthId] = useState<string | null>(null);
  const [selectedInterviewId, setSelectedInterviewId] = useState<string | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [liveTableCounts, setLiveTableCounts] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchAdminOverviewAnalyticsWithStatusApi(range);
      if (result.ok) {
        setData(result.data);
      } else {
        setLoadError({ status: result.status, message: result.error });
      }
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const notify = (msg: string) => {
    onNotifyToast?.(msg);
  };

  const pendingClientsList =
    data?.clients.filter(
      (c) => (c.approvalStatus ?? (c.approved ? 'approved' : 'pending')) === 'pending'
    ) || [];

  const handleJumpTab = (tab: string) => {
    const valid = SIDEBAR_ITEMS.some((i) => i.id === tab);
    if (valid) {
      setSelectedCandidateAuthId(null);
      setActiveTab(tab as AdminPortalTab);
    }
  };

  const handleOpenCandidate = (authId: string) => {
    setActiveTab('candidates');
    setSelectedCandidateAuthId(authId);
  };

  const handleOpenInterview = (interviewId: string) => {
    setSelectedCandidateAuthId(null);
    setActiveTab('interviews');
    setSelectedInterviewId(interviewId);
  };

  const liveTotalRecords = liveTableCounts
    ? Object.values(liveTableCounts).reduce((sum, n) => sum + (Number(n) || 0), 0)
    : null;

  return (
    <div className="space-y-6">
      {hasConvexProvider && (
        <AdminLiveCountsBridge callerAuthId={user.id} onCounts={setLiveTableCounts} />
      )}

      {/* Top Admin Control Strip with Pending Clients Bell */}
      <Card>
        <CardContent className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Vantage ATS · Admin Command Portal
            </div>
            <h1 className="text-lg font-bold text-foreground">
              {selectedCandidateAuthId
                ? 'Candidate Profile Dossier'
                : SIDEBAR_ITEMS.find((i) => i.id === activeTab)?.label || 'Overview'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 relative">
            {liveTotalRecords !== null && (
              <Badge variant="default" className="font-mono text-[10px]">
                <Database className="w-3 h-3" />
                Live Convex · {liveTotalRecords} rows
              </Badge>
            )}

            {/* Pending Clients Bell */}
            <div className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBellOpen((o) => !o)}
                className="rounded-xl"
                aria-label="Pending client alerts"
              >
                <Bell
                  className={`w-4 h-4 ${
                    pendingClientsList.length > 0 ? 'text-amber-300' : 'text-muted-foreground'
                  }`}
                />
                <span>Alerts</span>
                {pendingClientsList.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#0b0f17] font-mono text-[10px] font-bold">
                    {pendingClientsList.length}
                  </span>
                )}
              </Button>

              {bellOpen && (
                <Card className="absolute right-0 mt-2 w-72 bg-background z-40 shadow-2xl">
                  <CardContent className="p-3 space-y-2 text-xs">
                    <div className="font-semibold text-foreground flex items-center justify-between">
                      <span>Pending Client Approvals</span>
                      <span className="font-mono text-amber-300">{pendingClientsList.length}</span>
                    </div>
                    {pendingClientsList.length === 0 ? (
                      <p className="text-muted-foreground">No pending client requests right now.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {pendingClientsList.map((pc) => (
                          <button
                            key={pc.id}
                            type="button"
                            onClick={() => {
                              setBellOpen(false);
                              setSelectedCandidateAuthId(null);
                              setActiveTab('clients');
                            }}
                            className="w-full text-left p-2 rounded-lg bg-card hover:bg-secondary border border-border cursor-pointer"
                          >
                            <div className="font-semibold text-foreground">
                              {pc.companyName || pc.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{pc.email}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadAnalytics}
              className="rounded-xl"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-primary ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {onLogout && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onLogout}
                className="rounded-xl sm:hidden text-muted-foreground"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main 2-Column Layout: Sticky Left Sidebar + Tab Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-3 xl:col-span-2 lg:sticky lg:top-20 p-3 space-y-1">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Navigation
          </div>
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'clients' && pendingClientsList.length > 0
                ? pendingClientsList.length
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedCandidateAuthId(null);
                  setActiveTab(item.id);
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-primary/20 border border-primary/60 text-foreground font-semibold'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-primary' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {badge !== null && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#0b0f17] font-mono text-[10px] font-bold">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </Card>

        <div className="lg:col-span-9 xl:col-span-10 min-w-0">
          {loading && !data ? (
            <Card>
              <CardContent className="p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                Loading admin console data...
              </CardContent>
            </Card>
          ) : !data ? (
            <Alert variant="destructive" className="space-y-3">
              <AlertDescription className="space-y-3">
                <p>{loadError?.message || 'Unable to load admin console data.'}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={loadAnalytics}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry loading
                  </Button>
                  {loadError?.status === 401 && (
                    <Button type="button" variant="secondary" size="sm" onClick={onForceLogout}>
                      Sign in again
                    </Button>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          ) : selectedCandidateAuthId ? (
            <AdminCandidateProfileView
              authId={selectedCandidateAuthId}
              onBack={() => setSelectedCandidateAuthId(null)}
              onNotify={notify}
            />
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  data={data}
                  range={range}
                  onChangeRange={setRange}
                  onOpenCandidate={handleOpenCandidate}
                  onOpenInterview={handleOpenInterview}
                  onJumpTab={handleJumpTab}
                />
              )}
              {activeTab === 'clients' && (
                <AdminClientsTab
                  clients={data.clients}
                  onReload={loadAnalytics}
                  onNotify={notify}
                />
              )}
              {activeTab === 'candidates' && (
                <AdminCandidatesTab
                  candidates={data.candidates}
                  onSelectCandidate={(authId) => setSelectedCandidateAuthId(authId)}
                />
              )}
              {activeTab === 'sessions' && <AdminSessionsTab sessions={data.sessions} />}
              {activeTab === 'activity' && (
                <AdminActivityTab
                  activity={data.activity}
                  onOpenCandidate={handleOpenCandidate}
                />
              )}
              {activeTab === 'interviews' && (
                <AdminInterviewsTab
                  interviews={data.interviews}
                  selectedInterviewId={selectedInterviewId}
                  onSelectInterviewId={setSelectedInterviewId}
                />
              )}
              {activeTab === 'ai-decisions' && (
                <AdminAiDecisionsTab
                  decisions={data.aiDecisions}
                  onOpenCandidate={handleOpenCandidate}
                />
              )}
              {activeTab === 'companies-roles' && (
                <AdminCompaniesAndRolesTab
                  companies={data.companies}
                  onReload={loadAnalytics}
                  onCatalogUpdated={onCatalogUpdated}
                  onNotify={notify}
                />
              )}
              {activeTab === 'data-explorer' && (
                <AdminDataExplorer callerAuthId={user.id} embedded />
              )}
              {activeTab === 'settings' && (
                <AdminSettingsTab
                  data={data}
                  onForceLogout={onForceLogout}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
