'use client';

import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, LogOut, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  HIRING_COMPANIES,
  TSIT_COMPANY,
  TSIT_MIN_MATCH_SCORE,
  TSIT_ROLES,
  findCompanyAndJd,
} from '../data/companies';
import {
  ApplicationRecord,
  AuthUser,
  CandidateProfileRecord,
  CompanyInfo,
  CompanyMatchResult,
  GitHubVerificationResult,
  InterviewRecord,
  InterviewTranscriptEntry,
  JobDescription,
  LinkedInVerificationResult,
  MastraVerificationReport,
  ParsedResume,
  PortfolioCheckResult,
} from '../types/ats';
import { validatePersonalLinkedInUrl } from '../../shared/decisionRules';
import {
  clearInMemoryAuthToken,
  clearLegacyClientAuthKeys,
  downloadOriginalResumeApi,
  fetchCatalogApi,
  fetchSessionUser,
  fetchUserWorkspaceApi,
  logoutAccountApi,
  patchInterviewApi,
  saveInterviewApi,
  saveProfileToServerApi,
  submitApplicationApi,
  updateUserPreferencesApi,
  uploadResumeToStorageApi,
  verifyLinkedInWithInngestApi,
} from '../lib/storage';
import {
  ensureAbsoluteHttpUrl,
  extractRawTextFromFile,
  fileToBase64,
  normalizeGitHubUrl,
  normalizeLinkedInUrl,
  parseDocumentWithGemini,
  parseResumeFile,
} from '../lib/resumeParser';
import { verifyGitHubFromResume } from '../lib/githubVerifier';
import {
  checkPortfolioReachability,
  computeOverallVerdict,
  evaluateLinkedInUrlLocally,
} from '../lib/verificationEngine';
import { runMastraProfileVerification } from '../lib/mastraAgent';
import { computeLocalCompanyMatches, triggerInngestResumeIngested } from '../lib/jdMatcher';
import { evaluateInterviewTranscript } from '../lib/interviewAgent';
import { WelcomeAuthPage, type AuthPageRoute } from './WelcomeAuthPage';
import { TsitWordmarkTile } from './CompanyLogo';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

const ViewLoadingFallback = () => (
  <div className="py-16 flex items-center justify-center text-xs text-muted-foreground gap-2">
    <Loader2 className="w-5 h-5 animate-spin text-primary" />
    <span>Loading view...</span>
  </div>
);

const AnimatedNetworkBg = dynamic(
  () => import('./AnimatedNetworkBg').then((m) => m.AnimatedNetworkBg),
  { ssr: false }
);
const UserHomeSection = dynamic(
  () => import('./UserHomeSection').then((m) => m.UserHomeSection),
  { loading: ViewLoadingFallback }
);
const VerificationWorkspace = dynamic(
  () => import('./VerificationWorkspace').then((m) => m.VerificationWorkspace),
  { loading: ViewLoadingFallback }
);
const InterviewSchedulerModal = dynamic(
  () => import('./InterviewSchedulerModal').then((m) => m.InterviewSchedulerModal),
  { ssr: false }
);
const InterviewDeviceCheckModal = dynamic(
  () => import('./InterviewDeviceCheckModal').then((m) => m.InterviewDeviceCheckModal),
  { ssr: false }
);
const InterviewReportView = dynamic(
  () => import('./InterviewReportView').then((m) => m.InterviewReportView),
  { loading: ViewLoadingFallback }
);
const InterviewReportSkeleton = dynamic(
  () => import('./InterviewReportView').then((m) => m.InterviewReportSkeleton),
  { loading: ViewLoadingFallback }
);
const InterviewReportErrorCard = dynamic(
  () => import('./InterviewReportView').then((m) => m.InterviewReportErrorCard),
  { loading: ViewLoadingFallback }
);
const DemoProfilePage = dynamic(
  () => import('./DemoProfilePages').then((m) => m.DemoProfilePage),
  { loading: ViewLoadingFallback }
);
const MyMatchesPage = dynamic(
  () => import('./MyMatchesPage').then((m) => m.MyMatchesPage),
  { loading: ViewLoadingFallback }
);
const PrivateImportsPanel = dynamic(
  () => import('./PrivateImportsPanel').then((m) => m.PrivateImportsPanel),
  { loading: ViewLoadingFallback }
);
const ApplicationsListView = dynamic(
  () => import('./ApplicationsAndInterviews').then((m) => m.ApplicationsListView),
  { loading: ViewLoadingFallback }
);
const InterviewsListView = dynamic(
  () => import('./ApplicationsAndInterviews').then((m) => m.InterviewsListView),
  { loading: ViewLoadingFallback }
);
const ClientPortalView = dynamic(
  () => import('./RolePortals').then((m) => m.ClientPortalView),
  { ssr: false, loading: ViewLoadingFallback }
);
const AdminPortalShell = dynamic(
  () => import('./admin/AdminPortalShell').then((m) => m.AdminPortalShell),
  { ssr: false, loading: ViewLoadingFallback }
);
const InterviewRoom = dynamic(
  () => import('./InterviewRoom').then((m) => m.InterviewRoom),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 z-50 bg-background/95 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    ),
  }
);

type AppRoute =
  | '/welcome'
  | '/user'
  | '/user/login'
  | '/user/register'
  | '/user/dashboard'
  | '/user/matches'
  | '/user/imports'
  | '/user/applications'
  | '/user/interviews'
  | '/client'
  | '/client/login'
  | '/client/register'
  | '/admin'
  | '/admin/login'
  | '/admin/register'
  | '/client-portal'
  | '/admin-portal'
  | '/admin/data'
  | `/profile/${string}`;

function normalizePath(pathname: string): AppRoute {
  if (pathname === '/' || pathname === '') return '/welcome';
  if (pathname === '/dashboard') return '/user/dashboard';
  if (pathname === '/matches') return '/user/matches';
  if (pathname === '/imports') return '/user/imports';
  if (pathname === '/applications') return '/user/applications';
  if (pathname === '/interviews') return '/user/interviews';
  if (pathname === '/user/profile') return '/user/dashboard';

  if (/^\/profile\/(?:linkedin|demo)\//i.test(pathname)) {
    return '/user/dashboard';
  }
  if (/^\/profile\/(?:github|portfolio)\//i.test(pathname)) {
    return pathname as AppRoute;
  }

  const valid: AppRoute[] = [
    '/welcome',
    '/user',
    '/user/login',
    '/user/register',
    '/user/dashboard',
    '/user/matches',
    '/user/imports',
    '/user/applications',
    '/user/interviews',
    '/client',
    '/client/login',
    '/client/register',
    '/admin',
    '/admin/login',
    '/admin/register',
    '/client-portal',
    '/admin-portal',
    '/admin/data',
  ];
  return valid.includes(pathname as AppRoute) ? (pathname as AppRoute) : '/welcome';
}

function parseProfileRoute(
  pathname: string
): { kind: 'github' | 'portfolio'; identifier: string } | null {
  const match = pathname.match(/^\/profile\/(github|portfolio)\/([^/?#]+)/i);
  if (!match) return null;
  return {
    kind: match[1].toLowerCase() as 'github' | 'portfolio',
    identifier: decodeURIComponent(match[2]),
  };
}

function isProtectedUserPath(path: string): boolean {
  if (path.startsWith('/profile/')) return true;
  if (path === '/user/login' || path === '/user/register') return false;
  return path.startsWith('/user/');
}

function isProtectedAdminPath(path: string): boolean {
  return path === '/admin-portal' || path === '/admin/data';
}

function isPublicAuthRoute(path: AppRoute): path is AuthPageRoute {
  return (
    path === '/welcome' ||
    path === '/user' ||
    path === '/user/login' ||
    path === '/user/register' ||
    path === '/client' ||
    path === '/client/login' ||
    path === '/client/register' ||
    path === '/admin' ||
    path === '/admin/login' ||
    path === '/admin/register'
  );
}

export function VantageAppShell({ initialPath = '/welcome' }: { initialPath?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionUser, setSessionUserState] = useState<AuthUser | null>(null);
  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);

  const route = useMemo(
    () => normalizePath(pathname || initialPath || '/welcome'),
    [pathname, initialPath]
  );

  const navigate = useCallback(
    (nextPath: string) => {
      const normalized = normalizePath(nextPath);
      if (pathname !== normalized) {
        router.push(normalized);
      }
    },
    [pathname, router]
  );

  const replaceRoute = useCallback(
    (nextPath: string) => {
      const normalized = normalizePath(nextPath);
      if (pathname !== normalized) {
        router.replace(normalized);
      }
    },
    [pathname, router]
  );

  // Verify HttpOnly session cookie on initial load
  useEffect(() => {
    clearLegacyClientAuthKeys();
    let cancelled = false;
    const currentPath = normalizePath(pathname || initialPath || '/welcome');
    const failsafeTimer = window.setTimeout(() => {
      if (!cancelled) {
        setCheckingSession(false);
      }
    }, 5500);

    fetchSessionUser()
      .catch(() => null)
      .then((user) => {
        if (cancelled) return;
        setSessionUserState(user);

        if (!user) {
          if (isProtectedUserPath(currentPath)) {
            replaceRoute('/user/login');
          } else if (currentPath === '/client-portal') {
            replaceRoute('/client');
          } else if (isProtectedAdminPath(currentPath)) {
            replaceRoute('/admin');
          }
        } else if (isPublicAuthRoute(currentPath)) {
          if (user.role === 'admin') replaceRoute('/admin-portal');
          else if (user.role === 'client') replaceRoute('/client-portal');
          else replaceRoute('/user/dashboard');
        } else if (isProtectedAdminPath(currentPath) && user.role !== 'admin') {
          replaceRoute(user.role === 'client' ? '/client-portal' : '/user/dashboard');
        }
      })
      .finally(() => {
        window.clearTimeout(failsafeTimer);
        if (!cancelled) setCheckingSession(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(failsafeTimer);
    };
    // Run initial session hydration on mount; route guard below monitors ongoing changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enforce client-side route guard on every route or session change
  useEffect(() => {
    if (checkingSession) return;
    if (!sessionUser && isProtectedUserPath(route)) {
      replaceRoute('/user/login');
      return;
    }
    if (!sessionUser && route === '/client-portal') {
      replaceRoute('/client');
      return;
    }
    if (!sessionUser && isProtectedAdminPath(route)) {
      replaceRoute('/admin');
      return;
    }
    if (sessionUser && isProtectedAdminPath(route) && sessionUser.role !== 'admin') {
      replaceRoute(sessionUser.role === 'client' ? '/client-portal' : '/user/dashboard');
    }
  }, [checkingSession, replaceRoute, route, sessionUser]);

  // Dynamic catalog (base companies + admin custom roles)
  const [catalogCompanies, setCatalogCompanies] = useState<CompanyInfo[]>(HIRING_COMPANIES);

  // User-scoped ATS state (strictly hydrated from server per sessionUser.id)
  const [resume, setResume] = useState<ParsedResume | null>(null);
  const [savedProfile, setSavedProfile] = useState<CandidateProfileRecord | null>(null);
  const [parsingResume, setParsingResume] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [verifyingMastra, setVerifyingMastra] = useState(false);
  const [mastraReport, setMastraReport] = useState<MastraVerificationReport | null>(null);
  const [mastraLinkedinResult, setMastraLinkedinResult] =
    useState<LinkedInVerificationResult | null>(null);
  const latestLinkedinResultRef = useRef<LinkedInVerificationResult | null>(null);
  const [linkedinUrlDraft, setLinkedinUrlDraft] = useState('');
  const [noLinkedIn, setNoLinkedIn] = useState(false);
  const [verifyingLinkedinPdf, setVerifyingLinkedinPdf] = useState(false);
  const [targetRoleId, setTargetRoleId] = useState<string>(
    `${TSIT_COMPANY.id}::${TSIT_ROLES[0].id}`
  );

  const [github, setGithub] = useState<GitHubVerificationResult | null>(null);
  const [loadingGithub, setLoadingGithub] = useState(false);

  const [portfolio, setPortfolio] = useState<PortfolioCheckResult>({
    url: null,
    status: 'no_link',
    message: 'No portfolio link found in the resume.',
  });
  const [checkingPortfolio, setCheckingPortfolio] = useState(false);

  const [matches, setMatches] = useState<CompanyMatchResult[]>([]);
  const [aiOverallSummary, setAiOverallSummary] = useState<string | null>(null);
  const [loadingAiReasons, setLoadingAiReasons] = useState(false);

  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [interviews, setInterviews] = useState<InterviewRecord[]>([]);
  const [bookedSlotsByDate, setBookedSlotsByDate] = useState<Record<string, string[]>>({});

  useEffect(() => {
    latestLinkedinResultRef.current = mastraLinkedinResult;
  }, [mastraLinkedinResult]);

  useEffect(() => {
    if (!sessionUser) return;
    fetchCatalogApi().then((cat) => {
      if (cat?.companies && cat.companies.length > 0) {
        setCatalogCompanies(cat.companies);
      }
    });
  }, [sessionUser]);

  const resolveCatalogCompanyAndJd = useCallback(
    (
      companyIdOrName: string,
      jdIdOrTitle?: string
    ): { company: CompanyInfo; jd: JobDescription | null } => {
      const lowerComp = companyIdOrName.toLowerCase();
      const company =
        catalogCompanies.find(
          (c) => c.id.toLowerCase() === lowerComp || c.name.toLowerCase() === lowerComp
        ) || findCompanyAndJd(companyIdOrName, jdIdOrTitle).company;
      if (!jdIdOrTitle) {
        return { company, jd: company.jds[0] ?? null };
      }
      const lowerJd = jdIdOrTitle.toLowerCase();
      const jd =
        company.jds.find(
          (j) => j.id.toLowerCase() === lowerJd || j.title.toLowerCase() === lowerJd
        ) ||
        findCompanyAndJd(companyIdOrName, jdIdOrTitle).jd ||
        company.jds[0] ||
        null;
      return { company, jd };
    },
    [catalogCompanies]
  );

  // Interview workflow state
  const [schedulerTarget, setSchedulerTarget] = useState<{
    company: CompanyInfo;
    jd: JobDescription;
    existingInterview?: InterviewRecord | null;
  } | null>(null);
  const [scheduledSuccessNavigate, setScheduledSuccessNavigate] = useState(false);
  const [deviceCheckInterview, setDeviceCheckInterview] = useState<InterviewRecord | null>(null);
  const [activeRoomSession, setActiveRoomSession] = useState<{
    interview: InterviewRecord;
    textOnly: boolean;
    stream: MediaStream | null;
    recordingConsent: boolean;
    selectedVoiceURI?: string;
  } | null>(null);
  const [localVideoUrls, setLocalVideoUrls] = useState<Record<string, string>>({});
  const [completedReportModalId, setCompletedReportModalId] = useState<string | null>(null);
  const [evaluatingReportId, setEvaluatingReportId] = useState<string | null>(null);
  const [reportErrorById, setReportErrorById] = useState<Record<string, string>>({});

  const showToast = useCallback((msg: string) => {
    toast(msg);
  }, []);

  const refreshWorkspace = useCallback(async (userId: string) => {
    const ws = await fetchUserWorkspaceApi(userId);
    if (!ws) return;
    if (ws.resume) {
      ws.resume.links = {
        ...ws.resume.links,
        github: normalizeGitHubUrl(ws.resume.links.github),
        linkedin: normalizeLinkedInUrl(ws.resume.links.linkedin),
        portfolio: ensureAbsoluteHttpUrl(ws.resume.links.portfolio),
      };
    }
    setResume(ws.resume);
    setSavedProfile(ws.profile);
    if (ws.profile?.aiOverallSummary) {
      setAiOverallSummary(ws.profile.aiOverallSummary);
    }
    if (ws.profile?.linkedin) {
      const normalizedLi =
        (ws.profile.linkedin.status as string) === 'Link provided, content not verified'
          ? {
              ...ws.profile.linkedin,
              status: 'Verified' as const,
              summaryMessage: `Personal LinkedIn /in/${ws.profile.linkedin.handle || ''} profile URL verified.`,
            }
          : ws.profile.linkedin;
      setMastraLinkedinResult(normalizedLi);
      setNoLinkedIn(Boolean(normalizedLi.noLinkedInConfirmed));
      setLinkedinUrlDraft(
        normalizedLi.enteredUrl ||
          normalizedLi.profileUrl ||
          ws.resume?.links.linkedin ||
          ''
      );
    } else {
      setMastraLinkedinResult(null);
      setNoLinkedIn(false);
      setLinkedinUrlDraft(ws.resume?.links.linkedin || '');
    }
    if (ws.profile?.mastraReport) {
      setMastraReport(ws.profile.mastraReport);
    }
    setApplications(ws.applications);
    setInterviews(ws.interviews);
    setBookedSlotsByDate(ws.bookedSlotsByDate);
  }, []);

  useEffect(() => {
    if (!sessionUser) {
      setResume(null);
      setSavedProfile(null);
      setMastraReport(null);
      setMastraLinkedinResult(null);
      setLinkedinUrlDraft('');
      setNoLinkedIn(false);
      setAiOverallSummary(null);
      setApplications([]);
      setInterviews([]);
      setBookedSlotsByDate({});
      return;
    }
    if (sessionUser.role === 'user') {
      refreshWorkspace(sessionUser.id);
    }
  }, [refreshWorkspace, sessionUser]);

  // Run GitHub, Portfolio, Local Matching + Inngest ats/resume.ingested pipeline whenever resume or catalog changes
  useEffect(() => {
    if (!resume) {
      setGithub(null);
      setPortfolio({
        url: null,
        status: 'no_link',
        message: 'No portfolio link found in the resume.',
      });
      setMatches([]);
      setAiOverallSummary(null);
      setMastraReport(null);
      setMastraLinkedinResult(null);
      return;
    }

    let cancelled = false;

    setLoadingGithub(true);
    verifyGitHubFromResume(resume)
      .then((res) => {
        if (!cancelled) setGithub(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingGithub(false);
      });

    setCheckingPortfolio(true);
    checkPortfolioReachability(resume.links.portfolio)
      .then((res) => {
        if (!cancelled) setPortfolio(res);
      })
      .finally(() => {
        if (!cancelled) setCheckingPortfolio(false);
      });

    const computedMatches = computeLocalCompanyMatches(resume, catalogCompanies);
    setMatches(computedMatches);
    if (computedMatches[0]) {
      const topKey = `${computedMatches[0].company.id}::${computedMatches[0].bestJd.id}`;
      setTargetRoleId((prev) =>
        computedMatches.some((m) => `${m.company.id}::${m.bestJd.id}` === prev) ? prev : topKey
      );
    }

    setLoadingAiReasons(true);
    triggerInngestResumeIngested(resume, computedMatches)
      .then(({ aiOverallSummary: summary, reasons }) => {
        if (cancelled) return;
        setAiOverallSummary(summary);
        setMatches((prev) =>
          prev.map((m) => ({
            ...m,
            aiReason:
              reasons[`${m.company.id}::${m.bestJd.id}`] ??
              reasons[m.bestJd.title] ??
              m.aiReason,
          }))
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingAiReasons(false);
      });

    return () => {
      cancelled = true;
    };
  }, [resume, catalogCompanies]);

  // Run Mastra AI verification & auto-save Candidate Profile once GitHub + Portfolio checks settle
  useEffect(() => {
    if (!sessionUser || sessionUser.role !== 'user') return;
    if (!resume || loadingGithub || checkingPortfolio || matches.length === 0) return;

    let cancelled = false;
    const chosenMatch =
      matches.find(
        (m) => `${m.company.id}::${m.bestJd.id}` === targetRoleId || m.bestJd.id === targetRoleId
      ) ||
      matches[0] ||
      null;

    setVerifyingMastra(true);
    runMastraProfileVerification({
      resume,
      linkedinUrl: noLinkedIn ? null : resume.links.linkedin,
      noLinkedIn,
      existingLinkedin: latestLinkedinResultRef.current,
      github,
      portfolio,
      targetMatch: chosenMatch,
    })
      .then(({ linkedinResult: liRes, mastraReport: mReport }) => {
        if (cancelled) return;
        setMastraLinkedinResult(liRes);
        setMastraReport(mReport);

        const nextVerdict = computeOverallVerdict(resume, github, liRes, portfolio);
        const profilePayload: CandidateProfileRecord = {
          id: resume.candidateId || sessionUser.id,
          userId: sessionUser.id,
          resume,
          github,
          linkedin: liRes,
          portfolio,
          verdict: nextVerdict,
          mastraReport: mReport,
          matches,
          aiOverallSummary: aiOverallSummary || mReport.executiveAssessment,
          updatedAt: new Date().toISOString(),
        };
        setSavedProfile(profilePayload);
        saveProfileToServerApi(profilePayload);
      })
      .finally(() => {
        if (!cancelled) setVerifyingMastra(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    resume?.parsedAt,
    resume?.links.linkedin,
    noLinkedIn,
    loadingGithub,
    checkingPortfolio,
    github?.fetchedAt,
    portfolio.status,
    targetRoleId,
    aiOverallSummary,
  ]);

  const linkedinResult = useMemo(() => {
    if (!resume) {
      return {
        status: 'Not provided' as const,
        profileUrl: null,
        handle: null,
        nameSlugMatch: false,
        reachableStatus: null,
        summaryMessage: 'No LinkedIn URL provided.',
      };
    }
    return mastraLinkedinResult ?? evaluateLinkedInUrlLocally(resume, undefined, { noLinkedIn });
  }, [resume, mastraLinkedinResult, noLinkedIn]);

  const verdict = useMemo(
    () => computeOverallVerdict(resume, github, linkedinResult, portfolio),
    [resume, github, linkedinResult, portfolio]
  );

  const handleAuthenticated = (user: AuthUser) => {
    setSessionUserState(user);
    if (user.role === 'admin') navigate('/admin-portal');
    else if (user.role === 'client') navigate('/client-portal');
    else navigate('/user/dashboard');
  };

  const handleLogout = async () => {
    const role = sessionUser?.role;
    await logoutAccountApi();
    setSessionUserState(null);
    setResume(null);
    setSavedProfile(null);
    navigate(role === 'admin' ? '/admin/login' : role === 'client' ? '/client/login' : '/user/login');
  };

  const handleUploadResume = async (file: File) => {
    if (!sessionUser) return;
    setParsingResume(true);
    setResumeError(null);
    try {
      const [parsed, base64Data] = await Promise.all([
        parseResumeFile(file, 'resume'),
        fileToBase64(file),
      ]);
      const draftValidation =
        !noLinkedIn && linkedinUrlDraft.trim()
          ? validatePersonalLinkedInUrl(linkedinUrlDraft)
          : null;
      const mergedResume: ParsedResume =
        !parsed.links.linkedin && draftValidation?.ok && draftValidation.normalizedUrl
          ? {
              ...parsed,
              links: { ...parsed.links, linkedin: draftValidation.normalizedUrl },
            }
          : parsed;

      const stored = await uploadResumeToStorageApi({
        userId: sessionUser.id,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        resume: mergedResume,
      });
      if (stored.resume.links.linkedin) {
        setNoLinkedIn(false);
        setLinkedinUrlDraft(stored.resume.links.linkedin);
      }
      setResume(stored.resume);
      showToast(`Uploaded & parsed "${file.name}" (${stored.resume.skills.length} skills extracted).`);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Failed to parse or upload resume.');
    } finally {
      setParsingResume(false);
    }
  };

  const handleReParseDocText = async (text: string, title: string) => {
    if (!sessionUser) return;
    setParsingResume(true);
    setResumeError(null);
    try {
      const fileName = `${title}.txt`;
      const parsed = await parseDocumentWithGemini(text, fileName, false, 'resume');
      const base64Data = btoa(unescape(encodeURIComponent(text)));
      const stored = await uploadResumeToStorageApi({
        userId: sessionUser.id,
        fileName,
        mimeType: 'text/plain',
        base64Data,
        resume: parsed,
      });
      if (stored.resume.links.linkedin) {
        setNoLinkedIn(false);
        setLinkedinUrlDraft(stored.resume.links.linkedin);
      }
      setResume(stored.resume);
      showToast(`Imported "${title}" and matched against open roles.`);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Failed to import document.');
    } finally {
      setParsingResume(false);
    }
  };

  const handleDownloadOriginalResume = async () => {
    if (!resume || !sessionUser) return;
    const downloadedName = await downloadOriginalResumeApi(
      resume.sourceFileName || 'Resume.pdf',
      sessionUser.id,
      resume.storedFileId
    );
    showToast(`Downloaded original file: ${downloadedName}`);
  };

  const handleSetNoLinkedIn = async (nextFlag: boolean) => {
    setNoLinkedIn(nextFlag);
    if (!sessionUser || !resume) return;
    if (nextFlag) {
      setLinkedinUrlDraft('');
      const updatedResume: ParsedResume = {
        ...resume,
        links: { ...resume.links, linkedin: null },
      };
      setResume(updatedResume);
      try {
        const res = await verifyLinkedInWithInngestApi({
          linkedinUrl: null,
          noLinkedIn: true,
          resume: updatedResume,
        });
        setMastraLinkedinResult(res);
      } catch {
        // Fallback handled in effect
      }
      showToast('Updated LinkedIn setting: Not provided.');
    }
  };

  const handleVerifyLinkedInPdf = async (file: File, rawUrl: string) => {
    if (!sessionUser || !resume) return;
    const trimmedUrl = rawUrl.trim();
    const validation = trimmedUrl ? validatePersonalLinkedInUrl(trimmedUrl) : null;
    if (trimmedUrl && !validation?.ok) {
      showToast(
        validation?.error ||
          'Enter a valid personal LinkedIn URL (for example https://www.linkedin.com/in/your-name).'
      );
      return;
    }

    const effectiveUrl = validation?.normalizedUrl || resume.links.linkedin;
    if (!effectiveUrl) {
      showToast('Paste your personal LinkedIn /in/ profile URL before uploading your LinkedIn PDF.');
      return;
    }

    setVerifyingLinkedinPdf(true);
    try {
      const { text } = await extractRawTextFromFile(file);
      const updatedResume: ParsedResume =
        effectiveUrl !== resume.links.linkedin
          ? { ...resume, links: { ...resume.links, linkedin: effectiveUrl } }
          : resume;

      if (updatedResume !== resume) {
        setResume(updatedResume);
      }

      const liVerification = await verifyLinkedInWithInngestApi({
        linkedinUrl: effectiveUrl,
        noLinkedIn: false,
        resume: updatedResume,
        linkedinPdfText: text,
        linkedinPdfFileName: file.name,
      });

      setNoLinkedIn(false);
      setLinkedinUrlDraft(effectiveUrl);
      setMastraLinkedinResult(liVerification);

      const chosenMatch =
        matches.find(
          (m) => `${m.company.id}::${m.bestJd.id}` === targetRoleId || m.bestJd.id === targetRoleId
        ) ||
        matches[0] ||
        null;

      const { mastraReport: mReport } = await runMastraProfileVerification({
        resume: updatedResume,
        linkedinUrl: effectiveUrl,
        noLinkedIn: false,
        existingLinkedin: liVerification,
        github,
        portfolio,
        targetMatch: chosenMatch,
      });
      setMastraReport(mReport);

      const nextVerdict = computeOverallVerdict(updatedResume, github, liVerification, portfolio);
      const profilePayload: CandidateProfileRecord = {
        id: updatedResume.candidateId || sessionUser.id,
        userId: sessionUser.id,
        resume: updatedResume,
        github,
        linkedin: liVerification,
        portfolio,
        verdict: nextVerdict,
        mastraReport: mReport,
        matches,
        aiOverallSummary: aiOverallSummary || mReport.executiveAssessment,
        updatedAt: new Date().toISOString(),
      };
      setSavedProfile(profilePayload);
      await saveProfileToServerApi(profilePayload);
      showToast(`LinkedIn PDF checked: ${liVerification.status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to verify LinkedIn profile PDF.');
    } finally {
      setVerifyingLinkedinPdf(false);
    }
  };

  const handleVerifyWithMastra = async (rawUrl: string, overrideRoleId?: string) => {
    if (!sessionUser || !resume) return;
    const trimmed = rawUrl.trim();
    if (!noLinkedIn && !trimmed) {
      showToast('Paste your public profile link (https://www.linkedin.com/in/your-name) or select "I don\'t have LinkedIn".');
      return;
    }

    const validation = noLinkedIn ? null : validatePersonalLinkedInUrl(trimmed);
    if (!noLinkedIn && trimmed && !validation?.ok) {
      showToast(
        validation?.error ||
          'Invalid link. Only personal linkedin.com/in/ profile URLs are allowed.'
      );
      return;
    }

    const normalized = noLinkedIn ? null : validation?.normalizedUrl || null;
    if (normalized) {
      setLinkedinUrlDraft(normalized);
    }

    const updatedResume: ParsedResume =
      normalized !== resume.links.linkedin
        ? { ...resume, links: { ...resume.links, linkedin: normalized } }
        : resume;

    if (updatedResume !== resume) {
      const stored = await uploadResumeToStorageApi({
        userId: sessionUser.id,
        fileName: updatedResume.sourceFileName,
        mimeType: updatedResume.sourceMimeType || 'application/octet-stream',
        resume: updatedResume,
      }).catch(() => ({ resume: updatedResume, storedFileId: updatedResume.storedFileId || '' }));
      setResume(stored.resume);
    }

    const chosenId = overrideRoleId || targetRoleId;
    const chosenMatch =
      matches.find((m) => `${m.company.id}::${m.bestJd.id}` === chosenId || m.bestJd.id === chosenId) ||
      matches[0] ||
      null;

    setVerifyingMastra(true);
    try {
      const { linkedinResult: liRes, mastraReport: mReport } = await runMastraProfileVerification({
        resume: updatedResume,
        linkedinUrl: normalized,
        noLinkedIn,
        existingLinkedin: latestLinkedinResultRef.current,
        github,
        portfolio,
        targetMatch: chosenMatch,
      });
      setMastraLinkedinResult(liRes);
      setMastraReport(mReport);
      showToast(`Mastra AI verification updated (${liRes.status}).`);
    } finally {
      setVerifyingMastra(false);
    }
  };

  const handleRefreshGithub = () => {
    if (!resume) return;
    setLoadingGithub(true);
    verifyGitHubFromResume(resume, true)
      .then((res) => setGithub(res))
      .finally(() => setLoadingGithub(false));
  };

  const handleApplyAndOpenScheduler = async (
    company: CompanyInfo,
    jd: JobDescription,
    matchScore: number
  ) => {
    if (!sessionUser || !resume) return;
    const record: ApplicationRecord = {
      id: `app_${Date.now()}`,
      userId: sessionUser.id,
      candidateName: resume.name || sessionUser.name,
      candidateEmail: resume.email || sessionUser.email,
      companyId: company.id,
      companyName: company.name,
      jdId: jd.id,
      roleTitle: jd.title,
      matchScore,
      requiredThreshold: jd.minMatchScore ?? TSIT_MIN_MATCH_SCORE,
      verdict: verdict.verdict,
      status: 'Applied',
      appliedAt: new Date().toISOString(),
      skills: resume.skills,
    };

    try {
      const updatedApps = await submitApplicationApi(record);
      setApplications(updatedApps);
      showToast(`Applied to ${company.name} — ${jd.title}. Schedule your AI interview below.`);
      setScheduledSuccessNavigate(false);
      setSchedulerTarget({ company, jd, existingInterview: null });
    } catch {
      showToast('Failed to submit application.');
    }
  };

  const handleOpenScheduler = (company: CompanyInfo, jd: JobDescription) => {
    if (!sessionUser || !resume) return;
    setScheduledSuccessNavigate(false);
    setSchedulerTarget({ company, jd, existingInterview: null });
  };

  const handleRescheduleInterview = (interview: InterviewRecord) => {
    const resolved = resolveCatalogCompanyAndJd(
      interview.companyId || interview.companyName,
      interview.roleTitle
    );
    const company = resolved.company;
    const jd: JobDescription = resolved.jd ?? {
      id: 'custom_jd',
      companyId: company.id,
      title: interview.roleTitle,
      department: 'Engineering',
      location: company.location,
      workMode: 'Hybrid',
      experienceRange: '1+ yrs',
      requiredSkills: interview.requiredSkills,
      preferredSkills: [],
      responsibilities: [],
      qualifications: [],
      minYears: 1,
      minMatchScore: company.minMatchScore,
      employmentType: 'Full-time',
      summary: interview.jdSummary,
    };
    setScheduledSuccessNavigate(false);
    setSchedulerTarget({ company, jd, existingInterview: interview });
  };

  const handleConfirmSchedule = async (record: InterviewRecord, isReschedule: boolean) => {
    if (!sessionUser) return;
    try {
      const saved = await saveInterviewApi(record);
      setInterviews(saved.interviews);
      setApplications(saved.applications);
      setBookedSlotsByDate((prev) => {
        const list = new Set(prev[record.scheduledDate] || []);
        list.add(record.startTime);
        return { ...prev, [record.scheduledDate]: Array.from(list) };
      });
      setScheduledSuccessNavigate(true);
      showToast(
        isReschedule
          ? `Rescheduled ${record.companyName} interview to ${record.scheduledDate} at ${record.startTime}.`
          : `Scheduled ${record.companyName} AI interview for ${record.scheduledDate} at ${record.startTime}.`
      );
    } catch {
      showToast('Failed to save scheduled interview.');
    }
  };

  const handleUpdateInterview = async (interviewId: string, patch: Partial<InterviewRecord>) => {
    if (!sessionUser) return;
    try {
      const res = await patchInterviewApi(interviewId, patch, sessionUser.id);
      setInterviews(res.interviews);
      setApplications(res.applications);
    } catch {
      showToast('Unable to update interview state.');
    }
  };

  const handleSaveVoicePreferences = async (prefs: {
    preferredName?: string;
    namePronunciation?: string;
    preferredVoiceUri?: string;
  }) => {
    const res = await updateUserPreferencesApi(prefs);
    if (res.ok && res.user) {
      setSessionUserState(res.user);
      showToast('Saved your name pronunciation & English voice preferences.');
    } else {
      showToast(res.error || 'Unable to save voice preferences.');
    }
  };

  const runEvaluationForInterview = async (
    targetInterview: InterviewRecord,
    transcript: InterviewTranscriptEntry[],
    timeTakenSeconds: number,
    questionsAskedCount?: number
  ) => {
    if (!sessionUser) return;
    setReportErrorById((prev) => {
      const next = { ...prev };
      delete next[targetInterview.id];
      return next;
    });
    setEvaluatingReportId(targetInterview.id);

    try {
      const resolvedJd = resolveCatalogCompanyAndJd(
        targetInterview.companyId || targetInterview.companyName,
        targetInterview.roleTitle
      ).jd;
      const report = await evaluateInterviewTranscript({
        companyName: targetInterview.companyName,
        roleTitle: targetInterview.roleTitle,
        mode: targetInterview.mode,
        requiredSkills: targetInterview.requiredSkills,
        jdSummary: targetInterview.jdSummary || resolvedJd?.summary || '',
        responsibilities: resolvedJd?.responsibilities || [],
        questions: targetInterview.questions,
        transcript,
        resume,
        timeTakenSeconds,
        questionsAskedCount,
        displayName: resume?.name || sessionUser.name,
        preferredName: sessionUser.preferredName,
      });

      const updated = await patchInterviewApi(
        targetInterview.id,
        {
          status: 'Completed',
          transcript,
          report,
        },
        sessionUser.id
      );

      setInterviews(updated.interviews);
      setApplications(updated.applications);
      const decidedApp = updated.applications.find(
        (a) =>
          a.interviewId === targetInterview.id ||
          (a.companyId === targetInterview.companyId && a.roleTitle === targetInterview.roleTitle)
      );
      showToast(
        decidedApp?.aiDecision
          ? `Interview completed (${report.overallScore}/100) · AI Decision: ${decidedApp.aiDecision}`
          : `Interview completed! Overall score: ${report.overallScore}/100 (${report.recommendation})`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate structured evaluation report. Click Retry to try again.';
      setReportErrorById((prev) => ({
        ...prev,
        [targetInterview.id]: msg,
      }));
      showToast('Could not finish generating report. Your transcript is saved — click Retry.');
    } finally {
      setEvaluatingReportId((prev) => (prev === targetInterview.id ? null : prev));
    }
  };

  const handleRetryEvaluateInterview = async (interviewId: string) => {
    const iv = interviews.find((item) => item.id === interviewId);
    if (!iv) return;
    const sumDurations = iv.transcript.reduce(
      (sum, entry) => sum + (typeof entry.durationSeconds === 'number' ? entry.durationSeconds : 0),
      0
    );
    const spanSeconds =
      iv.startedAt && iv.endedAt
        ? Math.max(
            sumDurations,
            Math.round((new Date(iv.endedAt).getTime() - new Date(iv.startedAt).getTime()) / 1000)
          )
        : sumDurations;
    await runEvaluationForInterview(iv, iv.transcript, Math.max(15, spanSeconds || 120));
  };

  const handleTogglePracticeTask = async (interviewId: string, taskIndex: number) => {
    if (!sessionUser) return;
    const target = interviews.find((i) => i.id === interviewId);
    if (!target?.report) return;
    const existing = target.report.completedPracticeTasks || [];
    const nextTasks = existing.includes(taskIndex)
      ? existing.filter((idx) => idx !== taskIndex)
      : [...existing, taskIndex].sort((a, b) => a - b);
    const updatedReport = {
      ...target.report,
      completedPracticeTasks: nextTasks,
    };

    setInterviews((prev) =>
      prev.map((item) =>
        item.id === interviewId ? { ...item, report: updatedReport } : item
      )
    );

    try {
      const res = await patchInterviewApi(
        interviewId,
        { report: updatedReport },
        sessionUser.id
      );
      setInterviews(res.interviews);
      setApplications(res.applications);
    } catch {
      showToast('Unable to save practice task progress.');
    }
  };

  const handleFinishRoom = async (result: {
    transcript: InterviewTranscriptEntry[];
    timeTakenSeconds: number;
    questionsAskedCount: number;
    localVideoUrl: string | null;
  }) => {
    if (!sessionUser || !activeRoomSession) return;
    const targetInterview = activeRoomSession.interview;

    try {
      const savedTranscriptRes = await patchInterviewApi(
        targetInterview.id,
        {
          status: 'Completed',
          transcript: result.transcript,
          recordingConsent: activeRoomSession.recordingConsent,
          endedAt: new Date().toISOString(),
        },
        sessionUser.id
      );
      setInterviews(savedTranscriptRes.interviews);
      setApplications(savedTranscriptRes.applications);
    } catch {
      setInterviews((prev) =>
        prev.map((item) =>
          item.id === targetInterview.id
            ? {
                ...item,
                status: 'Completed',
                transcript: result.transcript,
                recordingConsent: activeRoomSession.recordingConsent,
                endedAt: new Date().toISOString(),
              }
            : item
        )
      );
    }

    if (result.localVideoUrl && activeRoomSession.recordingConsent) {
      setLocalVideoUrls((prev) => ({
        ...prev,
        [targetInterview.id]: result.localVideoUrl!,
      }));
    }

    setActiveRoomSession(null);
    setCompletedReportModalId(targetInterview.id);
    navigate('/user/interviews');

    await runEvaluationForInterview(
      targetInterview,
      result.transcript,
      result.timeTakenSeconds,
      result.questionsAskedCount
    );
  };

  const appliedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const app of applications) {
      const { company, jd } = resolveCatalogCompanyAndJd(
        app.companyId || app.companyName,
        app.jdId || app.roleTitle
      );
      if (jd) {
        s.add(`${company.id}::${jd.id}`);
      } else if (app.companyId && app.jdId) {
        s.add(`${app.companyId}::${app.jdId}`);
      }
    }
    return s;
  }, [applications, resolveCatalogCompanyAndJd]);

  if (checkingSession && !isPublicAuthRoute(route)) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-3 text-foreground"
        style={{ background: 'linear-gradient(180deg, #0b0f17 0%, #0e141f 100%)' }}
      >
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Checking authenticated session...</p>
      </div>
    );
  }

  // Auth / Welcome Routes OR Unauthenticated Access OR Unapproved Client Waiting Screen
  if (
    !sessionUser ||
    isPublicAuthRoute(route) ||
    (sessionUser.role === 'client' && !sessionUser.approved)
  ) {
    const authRoute: AuthPageRoute = isPublicAuthRoute(route)
      ? route
      : isProtectedUserPath(route)
      ? '/user/login'
      : isProtectedAdminPath(route)
      ? '/admin/login'
      : route === '/client-portal'
      ? '/client/login'
      : '/welcome';

    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <WelcomeAuthPage
            route={authRoute}
            onNavigate={navigate}
            onAuthenticated={handleAuthenticated}
            pendingClientUser={
              sessionUser?.role === 'client' && !sessionUser.approved ? sessionUser : null
            }
            onLogout={handleLogout}
          />
        </div>
      </div>
    );
  }

  // In-App New-Tab Profile Pages
  const profileViewMatch = parseProfileRoute(route);
  if (profileViewMatch) {
    return (
      <DemoProfilePage
        kind={profileViewMatch.kind}
        identifier={profileViewMatch.identifier}
        sessionUser={sessionUser}
        currentResume={resume}
        currentGithub={github}
        currentProfile={savedProfile}
      />
    );
  }

  const navLinks =
    sessionUser.role === 'user'
      ? [
          { path: '/user/dashboard', label: 'Profile & Matching' },
          { path: '/user/matches', label: 'My matches' },
          { path: '/user/imports', label: 'My Imports' },
          { path: '/user/applications', label: 'My applications' },
          { path: '/user/interviews', label: 'My interviews' },
        ]
      : sessionUser.role === 'client'
      ? [{ path: '/client-portal', label: 'Partner Portal' }]
      : [
          { path: '/admin-portal', label: 'Admin Console' },
          { path: '/admin/data', label: 'Data Explorer' },
        ];

  const completedModalInterview = completedReportModalId
    ? interviews.find((i) => i.id === completedReportModalId) || null
    : null;

  return (
    <div className="min-h-screen flex flex-col relative">
      <AnimatedNetworkBg />

      <input
        ref={quickUploadInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadResume(f);
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() =>
              navigate(
                sessionUser.role === 'admin'
                  ? '/admin-portal'
                  : sessionUser.role === 'client'
                  ? '/client-portal'
                  : '/user/dashboard'
              )
            }
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-foreground hover:text-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <TsitWordmarkTile size="sm" />
            <span>TSIT · Vantage ATS</span>
          </button>

          <nav className="flex items-center gap-5 md:gap-7 overflow-x-auto text-xs md:text-sm font-medium">
            {navLinks.map((link) => (
              <button
                key={link.path}
                type="button"
                onClick={() => navigate(link.path)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  route === link.path
                    ? 'text-primary border-b-2 border-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Badge variant="outline" className="hidden md:inline-flex uppercase font-mono text-[10px]">
              {sessionUser.role}
            </Badge>
            <span className="hidden sm:inline text-xs text-muted-foreground truncate max-w-[160px]">
              {sessionUser.name}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLogout}
              className="border border-border whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-8 space-y-12">
        {sessionUser.role === 'client' && <ClientPortalView user={sessionUser} />}

        {sessionUser.role === 'admin' && (
          <AdminPortalShell
            user={sessionUser}
            initialTab={route === '/admin/data' ? 'data-explorer' : 'overview'}
            onLogout={handleLogout}
            onForceLogout={() => {
              clearInMemoryAuthToken();
              setSessionUserState(null);
              navigate('/admin');
              showToast('All active sessions have been signed out.');
            }}
            onCatalogUpdated={(companies) => setCatalogCompanies(companies)}
            onNotifyToast={showToast}
          />
        )}

        {sessionUser.role === 'user' && route === '/user/dashboard' && (
          <>
            <UserHomeSection
              user={sessionUser}
              companies={catalogCompanies}
              resume={resume}
              verdict={verdict}
              matches={matches}
              applications={applications}
              interviews={interviews}
              appliedKeys={appliedKeys}
              onUploadResumeFile={handleUploadResume}
              onApply={handleApplyAndOpenScheduler}
              onScheduleInterview={handleOpenScheduler}
              onSaveVoicePreferences={handleSaveVoicePreferences}
              onNotifyToast={showToast}
            />

            <VerificationWorkspace
              userId={sessionUser.id}
              resume={resume}
              parsingResume={parsingResume}
              resumeError={resumeError}
              onUploadResume={handleUploadResume}
              onDownloadOriginalResume={handleDownloadOriginalResume}
              github={github}
              loadingGithub={loadingGithub}
              onRefreshGithub={handleRefreshGithub}
              linkedin={linkedinResult}
              noLinkedIn={noLinkedIn}
              verifyingLinkedinPdf={verifyingLinkedinPdf}
              linkedinUrlDraft={linkedinUrlDraft}
              onLinkedinUrlDraftChange={setLinkedinUrlDraft}
              onSetNoLinkedIn={handleSetNoLinkedIn}
              onVerifyLinkedInPdf={handleVerifyLinkedInPdf}
              verifyingMastra={verifyingMastra}
              mastraReport={mastraReport}
              onVerifyWithMastra={handleVerifyWithMastra}
              targetRoleId={targetRoleId}
              onChangeTargetRole={setTargetRoleId}
              portfolio={portfolio}
              checkingPortfolio={checkingPortfolio}
              verdict={verdict}
              matches={matches}
              aiOverallSummary={aiOverallSummary}
              loadingAiReasons={loadingAiReasons}
              appliedKeys={appliedKeys}
              onApply={handleApplyAndOpenScheduler}
              interviews={interviews}
              localVideoUrls={localVideoUrls}
              evaluatingReportId={evaluatingReportId}
              reportErrorById={reportErrorById}
              onRetryEvaluate={handleRetryEvaluateInterview}
              onTogglePracticeTask={handleTogglePracticeTask}
              onOpenInterviewsPage={() => navigate('/user/interviews')}
              onOpenImportsPage={() => navigate('/user/imports')}
              onNotifyToast={showToast}
            />
          </>
        )}

        {sessionUser.role === 'user' && route === '/user/matches' && (
          <MyMatchesPage
            resume={resume}
            matches={matches}
            aiOverallSummary={aiOverallSummary}
            loadingAiReasons={loadingAiReasons}
            appliedKeys={appliedKeys}
            onApply={handleApplyAndOpenScheduler}
            onTriggerUploadResume={() => quickUploadInputRef.current?.click()}
            onNotifyToast={showToast}
          />
        )}

        {sessionUser.role === 'user' && route === '/user/imports' && (
          <PrivateImportsPanel
            user={sessionUser}
            resume={resume}
            parsingResume={parsingResume}
            onImportRealFile={handleUploadResume}
            onReParseDocText={handleReParseDocText}
          />
        )}

        {sessionUser.role === 'user' && route === '/user/applications' && (
          <ApplicationsListView
            userId={sessionUser.id}
            applications={applications}
            onScheduleForApplication={(app) => {
              const resolved = resolveCatalogCompanyAndJd(
                app.companyId || app.companyName,
                app.jdId || app.roleTitle
              );
              handleOpenScheduler(resolved.company, resolved.jd ?? TSIT_ROLES[0]);
            }}
            onOpenInterviews={() => navigate('/user/interviews')}
          />
        )}

        {sessionUser.role === 'user' && route === '/user/interviews' && (
          <InterviewsListView
            userId={sessionUser.id}
            interviews={interviews}
            companies={catalogCompanies}
            hasResume={Boolean(resume)}
            localVideoUrls={localVideoUrls}
            evaluatingReportId={evaluatingReportId}
            reportErrorById={reportErrorById}
            onRetryEvaluate={handleRetryEvaluateInterview}
            onTogglePracticeTask={handleTogglePracticeTask}
            onStartDeviceCheck={(item) => setDeviceCheckInterview(item)}
            onReschedule={handleRescheduleInterview}
            onUpdateInterview={handleUpdateInterview}
            onQuickSchedule={handleOpenScheduler}
          />
        )}
      </main>

      {/* Quiet TSIT Digital Footer */}
      <footer className="relative z-10 border-t border-border/70 bg-background/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <TsitWordmarkTile size="sm" />
            <span>TSIT Digital · Vantage ATS · Verified Resume &amp; AI Interview Platform</span>
          </div>
          {sessionUser.role === 'user' && (
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => navigate('/user/dashboard')}
                className="hover:text-foreground cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => navigate('/user/matches')}
                className="hover:text-foreground cursor-pointer"
              >
                My matches
              </button>
              <button
                type="button"
                onClick={() => navigate('/user/applications')}
                className="hover:text-foreground cursor-pointer"
              >
                My applications
              </button>
              <button
                type="button"
                onClick={() => navigate('/user/interviews')}
                className="hover:text-foreground cursor-pointer"
              >
                My interviews
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Interview Scheduler Modal */}
      {schedulerTarget && resume && (
        <InterviewSchedulerModal
          user={sessionUser}
          company={schedulerTarget.company}
          jd={schedulerTarget.jd}
          resume={resume}
          bookedSlotsByDate={bookedSlotsByDate}
          existingInterview={schedulerTarget.existingInterview}
          onClose={() => {
            setSchedulerTarget(null);
            if (scheduledSuccessNavigate) {
              setScheduledSuccessNavigate(false);
              navigate('/user/interviews');
            }
          }}
          onConfirm={handleConfirmSchedule}
          onQuestionsReady={(interviewId, refinedQuestions) => {
            handleUpdateInterview(interviewId, { questions: refinedQuestions });
          }}
        />
      )}

      {/* Pre-Interview Device Check Modal */}
      {deviceCheckInterview && (
        <InterviewDeviceCheckModal
          interview={deviceCheckInterview}
          user={sessionUser}
          candidateName={resume?.name || sessionUser.name}
          onSavePreferences={handleSaveVoicePreferences}
          onCancel={() => setDeviceCheckInterview(null)}
          onProceed={({ textOnly, stream, recordingConsent, selectedVoiceURI }) => {
            const target = deviceCheckInterview;
            setDeviceCheckInterview(null);
            handleUpdateInterview(target.id, { status: 'Live', recordingConsent });
            setActiveRoomSession({
              interview: { ...target, status: 'Live', recordingConsent },
              textOnly,
              stream,
              recordingConsent,
              selectedVoiceURI,
            });
          }}
        />
      )}

      {/* Live Video Call AI Interview Room */}
      {activeRoomSession && resume && (
        <InterviewRoom
          interview={activeRoomSession.interview}
          resume={resume}
          user={sessionUser}
          selectedVoiceURI={activeRoomSession.selectedVoiceURI}
          initialStream={activeRoomSession.stream}
          textOnly={activeRoomSession.textOnly}
          recordingConsent={activeRoomSession.recordingConsent}
          onFinish={handleFinishRoom}
          onAbort={() => {
            const id = activeRoomSession.interview.id;
            setActiveRoomSession(null);
            handleUpdateInterview(id, { status: 'Scheduled' });
          }}
        />
      )}

      {/* Completed Interview Evaluation Report Modal */}
      {completedModalInterview &&
        (completedModalInterview.report ||
          evaluatingReportId === completedModalInterview.id ||
          Boolean(reportErrorById[completedModalInterview.id])) && (
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-4xl w-full my-8 space-y-3">
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setCompletedReportModalId(null)}
                  className="border border-border"
                >
                  <X className="w-4 h-4" />
                  Close Report
                </Button>
              </div>
              {evaluatingReportId === completedModalInterview.id ? (
                <InterviewReportSkeleton
                  companyName={completedModalInterview.companyName}
                  roleTitle={completedModalInterview.roleTitle}
                />
              ) : reportErrorById[completedModalInterview.id] && !completedModalInterview.report ? (
                <InterviewReportErrorCard
                  interview={completedModalInterview}
                  errorMessage={reportErrorById[completedModalInterview.id]}
                  retrying={evaluatingReportId === completedModalInterview.id}
                  onRetry={() => handleRetryEvaluateInterview(completedModalInterview.id)}
                />
              ) : (
                <InterviewReportView
                  interview={completedModalInterview}
                  localVideoUrl={localVideoUrls[completedModalInterview.id]}
                  onTogglePracticeTask={handleTogglePracticeTask}
                />
              )}
            </div>
          </div>
        )}
    </div>
  );
}
