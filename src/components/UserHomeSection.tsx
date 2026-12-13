'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  Filter,
  Loader2,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import { resolveSpeechName, speakableName } from '../../shared/speakableName';
import { speakText } from '../lib/speech';
import { convexRefs, useHasConvexProvider } from '../lib/convexClient';
import {
  ALL_DEPARTMENTS,
  ALL_EMPLOYMENT_TYPES,
  ALL_LOCATIONS,
  ALL_OPEN_ROLES,
  ALL_WORK_MODES,
  HIRING_COMPANIES,
  TSIT_COMPANY,
  TSIT_PRACTICES,
} from '../data/companies';
import { downloadJdPdf } from '../lib/pdfExport';
import { splitNameParts } from '../lib/utils';
import {
  ApplicationRecord,
  AuthUser,
  CompanyInfo,
  CompanyMatchResult,
  InterviewRecord,
  JobDescription,
  ParsedResume,
  TsitPractice,
  VerificationVerdict,
} from '../types/ats';
import { CompanyLogo, TsitWordmarkTile } from './CompanyLogo';
import { JdPreviewDrawer } from './JdPreviewDrawer';
import { PracticeInterviewModal } from './PracticeInterviewModal';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';

function UserHomeLiveBridge({
  authId,
  onCounts,
}: {
  authId: string;
  onCounts: (counts: { apps: number; interviews: number; matches: number }) => void;
}) {
  const live = useQuery(convexRefs.getUserMyData, { authId });
  useEffect(() => {
    if (live) {
      onCounts({
        apps: live.applications.length,
        interviews: live.interviews.length,
        matches: live.matches.length,
      });
    }
  }, [live, onCounts]);
  return null;
}

interface UserHomeSectionProps {
  user: AuthUser;
  companies?: CompanyInfo[];
  resume: ParsedResume | null;
  verdict: VerificationVerdict;
  matches: CompanyMatchResult[];
  applications: ApplicationRecord[];
  interviews: InterviewRecord[];
  appliedKeys: Set<string>;
  onUploadResumeFile: (file: File) => void;
  onApply: (company: CompanyInfo, jd: JobDescription, matchScore: number) => void;
  onScheduleInterview: (company: CompanyInfo, jd: JobDescription) => void;
  onSaveVoicePreferences?: (prefs: {
    preferredName?: string;
    namePronunciation?: string;
    preferredVoiceUri?: string;
  }) => Promise<void> | void;
  onNotifyToast?: (msg: string) => void;
}

const JOURNEY_STAGES = [
  'Apply',
  'AI screening and match',
  'Verification',
  'AI interview',
  'Hiring team review',
  'Offer',
];

export function UserHomeSection({
  user,
  companies,
  resume,
  verdict,
  matches,
  applications,
  interviews,
  appliedKeys,
  onUploadResumeFile,
  onApply,
  onScheduleInterview,
  onSaveVoicePreferences,
  onNotifyToast,
}: UserHomeSectionProps) {
  const hasConvexProvider = useHasConvexProvider();
  const [liveConvexCounts, setLiveConvexCounts] = useState<{
    apps: number;
    interviews: number;
    matches: number;
  } | null>(null);

  const companiesList = useMemo(
    () => (companies && companies.length > 0 ? companies : HIRING_COMPANIES),
    [companies]
  );
  const allOpenRoles = useMemo(
    () =>
      companiesList.length > 0
        ? companiesList.flatMap((company) => company.jds.map((jd) => ({ company, jd })))
        : ALL_OPEN_ROLES,
    [companiesList]
  );
  const { firstName } = splitNameParts(user.name);
  const cleanSpeakName = speakableName(user.name, user.preferredName);
  const [namePrefsOpen, setNamePrefsOpen] = useState(false);
  const [prefNameDraft, setPrefNameDraft] = useState(user.preferredName || '');
  const [phoneticDraft, setPhoneticDraft] = useState(user.namePronunciation || '');
  const [savingNamePrefs, setSavingNamePrefs] = useState(false);

  useEffect(() => {
    setPrefNameDraft(user.preferredName || '');
    setPhoneticDraft(user.namePronunciation || '');
  }, [user.preferredName, user.namePronunciation]);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const rolesSectionRef = useRef<HTMLElement | null>(null);

  // Company selection: TSIT Digital highlighted by default, plus optional All companies toggle outside track
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(TSIT_COMPANY.id);
  const [selectedPractice, setSelectedPractice] = useState<TsitPractice | null>(null);

  // Roles Carousel Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [workModeFilter, setWorkModeFilter] = useState<'All' | 'Onsite' | 'Hybrid' | 'Remote'>('All');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState<'All' | 'Full-time' | 'Contract' | 'Trainee'>('All');
  const [experienceLevel, setExperienceLevel] = useState<'All' | 'Entry' | 'Mid' | 'Senior'>('All');

  // Carousel navigation + pause + swipe
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Preview Drawer & Practice Modal & PDF loading
  const [drawerTarget, setDrawerTarget] = useState<{ company: CompanyInfo; jd: JobDescription } | null>(null);
  const [practiceTarget, setPracticeTarget] = useState<{ company: CompanyInfo; jd: JobDescription } | null>(null);
  const [downloadingJdKey, setDownloadingJdKey] = useState<string | null>(null);

  // Viewport width for >2360px duplicate guard in the single-row 10-company slider
  const [wideViewportGap, setWideViewportGap] = useState(16);
  useEffect(() => {
    const updateGap = () => {
      if (window.innerWidth > 2360) {
        const minTrack = window.innerWidth + 40;
        const cardSpace = 10 * 220;
        const neededGap = Math.ceil((minTrack - cardSpace) / 10);
        setWideViewportGap(Math.max(16, neededGap));
      } else {
        setWideViewportGap(16);
      }
    };
    updateGap();
    window.addEventListener('resize', updateGap);
    return () => window.removeEventListener('resize', updateGap);
  }, []);

  const matchByKey = useMemo(() => {
    const map = new Map<string, CompanyMatchResult>();
    for (const m of matches) {
      map.set(`${m.company.id}::${m.bestJd.id}`, m);
    }
    return map;
  }, [matches]);

  const bestScoreByCompany = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of matches) {
      const prev = map.get(m.company.id) ?? -1;
      if (m.score > prev) map.set(m.company.id, m.score);
    }
    return map;
  }, [matches]);

  const selectedCompany =
    selectedCompanyId === 'all'
      ? null
      : companiesList.find((c) => c.id === selectedCompanyId) || TSIT_COMPANY;

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allOpenRoles.filter(({ company, jd }) => {
      if (selectedCompanyId !== 'all' && company.id !== selectedCompanyId) return false;
      if (selectedPractice && company.id === TSIT_COMPANY.id && jd.practice !== selectedPractice) return false;
      if (departmentFilter !== 'All' && jd.department !== departmentFilter) return false;
      if (locationFilter !== 'All' && jd.location !== locationFilter) return false;
      if (workModeFilter !== 'All' && (jd.workMode || 'Hybrid') !== workModeFilter) return false;
      if (employmentTypeFilter !== 'All' && jd.employmentType !== employmentTypeFilter) return false;
      if (experienceLevel !== 'All') {
        if (experienceLevel === 'Entry' && jd.minYears > 1) return false;
        if (experienceLevel === 'Mid' && (jd.minYears < 2 || jd.minYears > 3)) return false;
        if (experienceLevel === 'Senior' && jd.minYears < 4) return false;
      }
      if (q) {
        const hit =
          jd.title.toLowerCase().includes(q) ||
          company.name.toLowerCase().includes(q) ||
          jd.department.toLowerCase().includes(q) ||
          jd.location.toLowerCase().includes(q) ||
          jd.requiredSkills.some((s) => s.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    if (resume) {
      list.sort((a, b) => {
        const sa = matchByKey.get(`${a.company.id}::${a.jd.id}`)?.score ?? 0;
        const sb = matchByKey.get(`${b.company.id}::${b.jd.id}`)?.score ?? 0;
        return sb - sa || a.jd.title.localeCompare(b.jd.title);
      });
    }
    return list;
  }, [
    allOpenRoles,
    departmentFilter,
    employmentTypeFilter,
    experienceLevel,
    locationFilter,
    matchByKey,
    resume,
    searchQuery,
    selectedCompanyId,
    selectedPractice,
    workModeFilter,
  ]);

  const topRoleKey = useMemo(() => {
    if (!resume || filteredRoles.length === 0) return null;
    const first = filteredRoles[0];
    return `${first.company.id}::${first.jd.id}`;
  }, [filteredRoles, resume]);

  useEffect(() => {
    setActiveSlide(0);
  }, [selectedCompanyId, selectedPractice, searchQuery, departmentFilter, locationFilter, workModeFilter, employmentTypeFilter, experienceLevel]);

  // Auto-advance carousel every 4 seconds unless paused or reduced motion
  useEffect(() => {
    if (carouselPaused || filteredRoles.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % filteredRoles.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [carouselPaused, filteredRoles.length]);

  const prevSlide = () => {
    if (filteredRoles.length === 0) return;
    setActiveSlide((prev) => (prev - 1 + filteredRoles.length) % filteredRoles.length);
  };

  const nextSlide = () => {
    if (filteredRoles.length === 0) return;
    setActiveSlide((prev) => (prev + 1) % filteredRoles.length);
  };

  // Real Application Journey Stage calculation
  const currentJourneyIndex = useMemo(() => {
    if (interviews.some((i) => i.status === 'Completed' && i.report)) return 4;
    if (interviews.some((i) => i.status === 'Scheduled' || i.status === 'Live')) return 3;
    if (verdict.verdict === 'Verified' || verdict.verdict === 'Partially verified') {
      return applications.length > 0 ? 2 : 1;
    }
    if (resume) return 1;
    return 0;
  }, [applications.length, interviews, resume, verdict.verdict]);

  const scrollToRoles = () => {
    rolesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDownloadRolePdf = (company: CompanyInfo, jd: JobDescription) => {
    const key = `${company.id}::${jd.id}`;
    setDownloadingJdKey(key);
    try {
      downloadJdPdf(company, jd);
      onNotifyToast?.(`Downloaded ${company.name} — ${jd.title} JD PDF.`);
    } finally {
      window.setTimeout(() => setDownloadingJdKey(null), 350);
    }
  };

  // Build visible carousel window: [prev, current, next] on desktop when >=3 items
  const carouselVisibleCards = useMemo(() => {
    if (filteredRoles.length === 0) return [];
    if (filteredRoles.length === 1) return [{ item: filteredRoles[0], offset: 0 }];
    if (filteredRoles.length === 2) {
      return [
        { item: filteredRoles[activeSlide % 2], offset: 0 },
        { item: filteredRoles[(activeSlide + 1) % 2], offset: 1 },
      ];
    }
    const prevIdx = (activeSlide - 1 + filteredRoles.length) % filteredRoles.length;
    const nextIdx = (activeSlide + 1) % filteredRoles.length;
    return [
      { item: filteredRoles[prevIdx], offset: -1 },
      { item: filteredRoles[activeSlide], offset: 0 },
      { item: filteredRoles[nextIdx], offset: 1 },
    ];
  }, [activeSlide, filteredRoles]);

  return (
    <div className="space-y-12">
      {hasConvexProvider && (
        <UserHomeLiveBridge authId={user.id} onCounts={setLiveConvexCounts} />
      )}

      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadResumeFile(f);
          e.target.value = '';
        }}
      />

      {/* A) HERO — Centered TSIT Digital Logo + Pulsing Ring + Headline + Subline + 2 Buttons + 3 Practice Buttons */}
      <section className="relative pt-4 pb-2 flex flex-col items-center text-center space-y-6">
        <div className="hero-logo-in relative flex flex-col items-center gap-3">
          <div className="relative flex items-center justify-center">
            <div
              className="soft-glow-pulse pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-r from-[#14b8a6]/30 via-[#2dd4bf]/20 to-[#38bdf8]/25 blur-xl"
              aria-hidden="true"
            />
            <TsitWordmarkTile size="lg" className="relative z-10 shadow-2xl" />
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Welcome back,{' '}
                <span className="text-foreground font-semibold">
                  {cleanSpeakName !== 'there' ? cleanSpeakName : firstName}
                </span>
                {onSaveVoicePreferences && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      onClick={() => setNamePrefsOpen((v) => !v)}
                      className="text-primary hover:underline cursor-pointer"
                    >
                      How should we say your name?
                    </button>
                  </>
                )}
              </p>
              {liveConvexCounts && (
                <Badge variant="default" className="font-mono text-[10px]">
                  <Database className="w-3 h-3" />
                  Live Convex · {liveConvexCounts.apps} apps · {liveConvexCounts.interviews} interviews
                </Badge>
              )}
            </div>

            {namePrefsOpen && onSaveVoicePreferences && (
              <Card className="w-full max-w-xl text-left shadow-xl">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Voice Greeting &amp; Name Pronunciation
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Interviewer says:{' '}
                      <strong className="text-primary">
                        {speakableName(user.name, prefNameDraft)}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Preferred first name</Label>
                      <Input
                        type="text"
                        value={prefNameDraft}
                        onChange={(e) => setPrefNameDraft(e.target.value)}
                        placeholder={cleanSpeakName !== 'there' ? cleanSpeakName : firstName}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        Phonetic spelling (audio only, optional)
                      </Label>
                      <Input
                        type="text"
                        value={phoneticDraft}
                        onChange={(e) => setPhoneticDraft(e.target.value)}
                        placeholder="e.g. Pree-ya"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const speechPreviewName = resolveSpeechName(
                          user.name,
                          prefNameDraft,
                          phoneticDraft
                        );
                        speakText(
                          `Hello ${speechPreviewName}, welcome to your AI interview.`,
                          {
                            voiceURI: user.preferredVoiceUri,
                            containsName: true,
                          }
                        );
                      }}
                    >
                      <Volume2 className="w-3.5 h-3.5 text-primary" />
                      Hear it
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingNamePrefs}
                      onClick={async () => {
                        setSavingNamePrefs(true);
                        try {
                          await onSaveVoicePreferences({
                            preferredName: prefNameDraft.trim(),
                            namePronunciation: phoneticDraft.trim(),
                          });
                          setNamePrefsOpen(false);
                        } finally {
                          setSavingNamePrefs(false);
                        }
                      }}
                    >
                      {savingNamePrefs ? 'Saving...' : 'Save'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <div className="hero-fade-up max-w-3xl space-y-4">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-foreground leading-tight">
            Your next role, matched{' '}
            <span className="bg-gradient-to-r from-[#14b8a6] via-[#5eead4] to-[#38bdf8] bg-clip-text text-transparent">
              before you hit apply.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Upload your resume once. Our AI scores your fit across every open role, verifies your profile and prepares your interview.
          </p>
        </div>

        <div className="hero-cta-in flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            size="lg"
            onClick={() => uploadInputRef.current?.click()}
            className="rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e] hover:shadow-[0_0_24px_rgba(20,184,166,0.45)]"
          >
            <Upload className="w-4 h-4" />
            Upload resume
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={scrollToRoles}
            className="rounded-xl"
          >
            <Briefcase className="w-4 h-4 text-primary" />
            Browse open roles
          </Button>
        </div>

        {/* Three Practice Selector Buttons under Hero */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {TSIT_PRACTICES.map((practice) => {
            const count = TSIT_COMPANY.jds.filter((j) => j.practice === practice).length;
            const active = selectedPractice === practice;
            return (
              <Button
                key={practice}
                type="button"
                variant={active ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => {
                  setSelectedCompanyId(TSIT_COMPANY.id);
                  setSelectedPractice((prev) => (prev === practice ? null : practice));
                  scrollToRoles();
                }}
                className={`rounded-xl h-9 ${
                  active ? 'bg-primary/20 border-primary text-foreground' : ''
                }`}
              >
                <span>{practice}</span>
                <span className="font-mono tabular-nums text-[11px] text-primary">{count}</span>
              </Button>
            );
          })}
        </div>
      </section>

      {/* B) SINGLE-ROW HIRING COMPANIES SLIDING STRIP (10 unique companies, 1 row ONLY) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Hiring Companies ({companiesList.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select a company to inspect its open roles and your match percentage.
            </p>
          </div>
          <Button
            type="button"
            variant={selectedCompanyId === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setSelectedPractice(null);
              setSelectedCompanyId((prev) => (prev === 'all' ? TSIT_COMPANY.id : 'all'));
            }}
            className="rounded-xl"
          >
            {selectedCompanyId === 'all'
              ? `Showing All Companies (${allOpenRoles.length} roles)`
              : 'All companies'}
          </Button>
        </div>

        <div className="companies-marquee-group relative overflow-hidden marquee-mask py-2">
          <div className="animate-companies-marquee" style={{ gap: `${wideViewportGap}px` }}>
            {/* Copy 1: 10 unique companies */}
            {companiesList.map((company) => {
              const selected = selectedCompanyId === company.id;
              const bestScore = bestScoreByCompany.get(company.id);
              return (
                <button
                  key={company.id}
                  type="button"
                  onClick={() => {
                    setSelectedPractice(null);
                    setSelectedCompanyId(company.id);
                  }}
                  style={
                    selected
                      ? {
                          borderColor: company.brandColor,
                          boxShadow: `0 0 22px ${company.brandColor}40`,
                        }
                      : undefined
                  }
                  className={`w-[180px] sm:w-[220px] shrink-0 text-left rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    selected
                      ? 'bg-[#18204B]'
                      : 'bg-card/90 border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <CompanyLogo company={company} size="md" />
                    <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                      {company.jds.length} roles
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground truncate">{company.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {company.industry}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/60">
                    <span className="text-muted-foreground">Min {company.minMatchScore}%</span>
                    {resume && typeof bestScore === 'number' ? (
                      <span className="font-mono tabular-nums font-bold text-primary">
                        {bestScore}% match
                      </span>
                    ) : (
                      <span className="text-slate-400">Select</span>
                    )}
                  </div>
                </button>
              );
            })}

            {/* Copy 2: Duplicate copy strictly for seamless CSS marquee loop */}
            <div
              className="companies-marquee-duplicate flex shrink-0"
              style={{ gap: `${wideViewportGap}px` }}
              aria-hidden="true"
            >
              {companiesList.map((company) => {
                const selected = selectedCompanyId === company.id;
                const bestScore = bestScoreByCompany.get(company.id);
                return (
                  <button
                    key={`${company.id}-loop`}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setSelectedPractice(null);
                      setSelectedCompanyId(company.id);
                    }}
                    style={
                      selected
                        ? {
                            borderColor: company.brandColor,
                            boxShadow: `0 0 22px ${company.brandColor}40`,
                          }
                        : undefined
                    }
                    className={`w-[180px] sm:w-[220px] shrink-0 text-left rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? 'bg-[#18204B]'
                        : 'bg-card/90 border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CompanyLogo company={company} size="md" />
                      <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                        {company.jds.length} roles
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground truncate">
                        {company.name}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {company.industry}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/60">
                      <span className="text-muted-foreground">Min {company.minMatchScore}%</span>
                      {resume && typeof bestScore === 'number' ? (
                        <span className="font-mono tabular-nums font-bold text-primary">
                          {bestScore}% match
                        </span>
                      ) : (
                        <span className="text-slate-400">Select</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* C) OPEN ROLES CAROUSEL */}
      <section id="open-roles-carousel" ref={rolesSectionRef} className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {selectedCompany ? (
              <CompanyLogo company={selectedCompany} size="lg" />
            ) : (
              <TsitWordmarkTile size="lg" />
            )}
            <div>
              <h2 className="text-xl font-bold text-foreground">
                {selectedCompany
                  ? `Open roles at ${selectedCompany.name}`
                  : 'Open roles across all 10 companies'}
                {selectedPractice ? ` — ${selectedPractice}` : ''}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {filteredRoles.length} matching role{filteredRoles.length === 1 ? '' : 's'} · Auto-sliding carousel (hover or use arrows to pause and inspect)
              </p>
            </div>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search role, company, or skill..."
              className="pl-10 rounded-xl bg-card text-xs"
            />
          </div>
        </div>

        {/* Search & Filters */}
        <Card className="bg-card/90">
          <CardContent className="p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-primary" />
                Filter Carousel
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setDepartmentFilter('All');
                  setLocationFilter('All');
                  setWorkModeFilter('All');
                  setEmploymentTypeFilter('All');
                  setExperienceLevel('All');
                  setSelectedPractice(null);
                }}
                className="h-auto p-0 text-xs"
              >
                Reset filters
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <select
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All departments</option>
                {ALL_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by location"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All locations</option>
                {ALL_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by work mode"
                value={workModeFilter}
                onChange={(e) => setWorkModeFilter(e.target.value as typeof workModeFilter)}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All work modes</option>
                {ALL_WORK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by employment type"
                value={employmentTypeFilter}
                onChange={(e) =>
                  setEmploymentTypeFilter(e.target.value as typeof employmentTypeFilter)
                }
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All types</option>
                {ALL_EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by experience"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as typeof experienceLevel)}
                className="h-9 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground"
              >
                <option value="All">All experience</option>
                <option value="Entry">Entry (0–1 yrs)</option>
                <option value="Mid">Mid (2–3 yrs)</option>
                <option value="Senior">Senior (4+ yrs)</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Horizontal Carousel */}
        {filteredRoles.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              No roles match your current filter selection. Reset filters or pick another company above.
            </CardContent>
          </Card>
        ) : (
          <div
            tabIndex={0}
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
            onFocus={() => setCarouselPaused(true)}
            onBlur={() => setCarouselPaused(false)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') prevSlide();
              if (e.key === 'ArrowRight') nextSlide();
            }}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = touchStartX.current - endX;
              if (Math.abs(diff) > 40) {
                if (diff > 0) nextSlide();
                else prevSlide();
              }
              touchStartX.current = null;
            }}
            className="relative outline-none space-y-4"
            aria-label="Open roles carousel"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground tabular-nums">
                Showing role <strong className="text-foreground">{activeSlide + 1}</strong> of{' '}
                <strong className="text-foreground">{filteredRoles.length}</strong>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={prevSlide}
                  aria-label="Previous role"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={nextSlide}
                  aria-label="Next role"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch transition-all duration-500">
              {carouselVisibleCards.map(({ item: { company, jd }, offset }) => {
                const roleKey = `${company.id}::${jd.id}`;
                const match = matchByKey.get(roleKey);
                const score = match?.score ?? 0;
                const isBestFit = topRoleKey === roleKey;
                const isCenter = offset === 0;
                const isPdfLoading = downloadingJdKey === roleKey;

                return (
                  <Card
                    key={`${roleKey}-${offset}`}
                    className={`p-5 flex flex-col justify-between gap-4 transition-all duration-500 ${
                      offset !== 0 ? 'hidden lg:flex opacity-85 scale-[0.98]' : 'flex'
                    } ${
                      isCenter
                        ? 'bg-[#141c2b] border-primary/65 shadow-[0_12px_36px_rgba(4,47,46,0.45)] lg:scale-[1.02]'
                        : 'bg-card/90'
                    }`}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <CompanyLogo company={company} size="md" />
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-primary">
                              {company.name}
                            </div>
                            <h3 className="text-sm sm:text-base font-bold text-foreground leading-snug line-clamp-2">
                              {jd.title}
                            </h3>
                          </div>
                        </div>

                        {isBestFit && (
                          <Badge variant="success" className="shrink-0 uppercase tracking-wider text-[10px]">
                            Best fit
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
                        <span>{jd.department}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-primary" />
                          {jd.location}
                        </span>
                        <span>·</span>
                        <span>{jd.workMode || 'Hybrid'}</span>
                        <span>·</span>
                        <span>{jd.employmentType}</span>
                        <span>·</span>
                        <span className="tabular-nums">{jd.experienceRange}</span>
                      </p>

                      {resume ? (
                        <div className="flex items-center justify-between bg-background/75 border border-border rounded-xl px-3.5 py-2 text-xs">
                          <span className="text-muted-foreground">Your match</span>
                          <span
                            className={`font-mono tabular-nums font-bold ${
                              score >= jd.minMatchScore ? 'text-emerald-300' : 'text-primary'
                            }`}
                          >
                            {score}%{' '}
                            {score >= jd.minMatchScore ? '· Matched' : `· Min ${jd.minMatchScore}%`}
                          </span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-muted-foreground bg-background/60 border border-border rounded-xl px-3 py-1.5">
                          Target match threshold:{' '}
                          <strong className="text-foreground tabular-nums">
                            {jd.minMatchScore}%
                          </strong>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {jd.requiredSkills.slice(0, 4).map((skill) => {
                          const hit = match?.matchedSkills.includes(skill);
                          return (
                            <Badge
                              key={skill}
                              variant={hit ? 'success' : 'secondary'}
                              className="text-[11px]"
                            >
                              {skill}
                            </Badge>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-border/60">
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setDrawerTarget({ company, jd })}
                          className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview JD
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPdfLoading}
                          onClick={() => handleDownloadRolePdf(company, jd)}
                        >
                          {isPdfLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                          ) : (
                            <Download className="w-3.5 h-3.5 text-primary" />
                          )}
                          Download JD (PDF)
                        </Button>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setPracticeTarget({ company, jd })}
                        className="w-full"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-primary" />
                        Practice interview
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Dots Indicator */}
            {filteredRoles.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {filteredRoles.slice(0, 15).map((entry, idx) => (
                  <button
                    key={`${entry.company.id}-${entry.jd.id}-dot`}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${entry.jd.title}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      activeSlide === idx
                        ? 'w-6 bg-primary'
                        : 'w-2 bg-border hover:bg-primary/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* D) APPLICATION JOURNEY STRIP */}
      <Card className="bg-card/95">
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Your Application Journey
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Track how your real resume moves from upload through verification and AI interviewing.
              </p>
            </div>
            <Badge variant="default">Current stage: {JOURNEY_STAGES[currentJourneyIndex]}</Badge>
          </div>

          <div className="relative pt-1">
            <div
              className="hidden md:block absolute top-5 left-4 right-4 h-0.5 bg-border"
              aria-hidden="true"
            >
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-[#14b8a6] transition-all duration-700"
                style={{ width: `${(currentJourneyIndex / (JOURNEY_STAGES.length - 1)) * 100}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 relative z-10">
              {JOURNEY_STAGES.map((stage, idx) => {
                const reached = idx <= currentJourneyIndex;
                const isCurrent = idx === currentJourneyIndex;
                return (
                  <div
                    key={stage}
                    className={`rounded-xl p-3 border text-xs flex flex-col gap-1.5 transition-colors ${
                      isCurrent
                        ? 'bg-[#132a2e] border-primary text-foreground'
                        : reached
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                        : 'bg-background/80 border-border text-muted-foreground'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] opacity-75">0{idx + 1}</span>
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          isCurrent
                            ? 'text-primary'
                            : reached
                            ? 'text-emerald-300'
                            : 'text-slate-600'
                        }`}
                      />
                    </div>
                    <span className="font-semibold leading-snug">{stage}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Drawers & Practice Modal */}
      {drawerTarget && (
        <JdPreviewDrawer
          company={drawerTarget.company}
          jd={drawerTarget.jd}
          resume={resume}
          match={matchByKey.get(`${drawerTarget.company.id}::${drawerTarget.jd.id}`) || null}
          alreadyApplied={appliedKeys.has(`${drawerTarget.company.id}::${drawerTarget.jd.id}`)}
          onClose={() => setDrawerTarget(null)}
          onApply={onApply}
          onTriggerUploadResume={() => uploadInputRef.current?.click()}
          onNotifyToast={onNotifyToast}
        />
      )}

      {practiceTarget && (
        <PracticeInterviewModal
          company={practiceTarget.company}
          jd={practiceTarget.jd}
          onClose={() => setPracticeTarget(null)}
          onScheduleRealInterview={resume ? onScheduleInterview : undefined}
        />
      )}
    </div>
  );
}
