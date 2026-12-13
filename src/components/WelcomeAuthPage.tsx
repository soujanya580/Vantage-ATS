'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Play,
  ShieldCheck,
  Square,
  ThumbsUp,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HIRING_COMPANIES } from '../data/companies';
import { AuthUser, UserRole } from '../types/ats';
import { convexRefs, useHasConvexProvider } from '../lib/convexClient';
import {
  fetchAdminExists,
  loginAccountApi,
  registerAccountApi,
  WelcomeEmailPreview,
} from '../lib/storage';
import { TsitWordmarkTile } from './CompanyLogo';
import { TrustAndNumbersSection } from './TrustAndNumbersSection';
import { BuddyRobot } from './BuddyRobot';
import { speakText, stopSpeaking } from '../lib/speech';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';

function LiveAdminExistsBridge({ onChange }: { onChange: (exists: boolean) => void }) {
  const exists = useQuery(convexRefs.adminExists, {});
  useEffect(() => {
    if (typeof exists === 'boolean') {
      onChange(exists);
    }
  }, [exists, onChange]);
  return null;
}

export type AuthPageRoute =
  | '/welcome'
  | '/user'
  | '/user/login'
  | '/user/register'
  | '/client'
  | '/client/login'
  | '/client/register'
  | '/admin'
  | '/admin/login'
  | '/admin/register';

interface WelcomeAuthPageProps {
  route: AuthPageRoute;
  onNavigate: (path: string) => void;
  onAuthenticated: (user: AuthUser) => void;
  pendingClientUser?: AuthUser | null;
  onLogout?: () => void;
}

const GENERAL_WELCOME_MESSAGE =
  "Hi! I'm Buddy. Welcome to Vantage ATS! Choose your workspace role to get started.";

const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string;
    message: string;
    description: string;
    icon: typeof User;
  }
> = {
  user: {
    label: 'User',
    message:
      "Welcome, User! I'm Buddy. Sign in and upload your resume to match with 31 open roles across 10 hiring companies.",
    description:
      'Upload your resume, verify GitHub & LinkedIn, and match JDs across TSIT Digital and 9 partner employers.',
    icon: User,
  },
  client: {
    label: 'Client',
    message:
      'Welcome, Client partner! Register your company and see matched candidates once the admin approves you.',
    description: 'Post company JDs and review verified candidates after workspace approval.',
    icon: Building2,
  },
  admin: {
    label: 'Admin',
    message: "Welcome, boss! Let's set up your workspace.",
    description: 'Approve partner companies, manage ATS verification rules, and monitor queues.',
    icon: ShieldCheck,
  },
};

export function WelcomeAuthPage({
  route,
  onNavigate,
  onAuthenticated,
  pendingClientUser,
  onLogout,
}: WelcomeAuthPageProps) {
  const activeRole: UserRole | null =
    route === '/user' || route === '/user/login' || route === '/user/register'
      ? 'user'
      : route === '/client' || route === '/client/login' || route === '/client/register'
      ? 'client'
      : route === '/admin' || route === '/admin/login' || route === '/admin/register'
      ? 'admin'
      : null;

  const hasConvexProvider = useHasConvexProvider();
  const [hasAdmin, setHasAdmin] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login'>(() => {
    if (route === '/user/register' || route === '/client/register' || route === '/admin/register') {
      return 'register';
    }
    if (route === '/user/login' || route === '/client/login' || route === '/admin/login' || route === '/user') {
      return 'login';
    }
    if (route === '/client') return 'register';
    return 'login';
  });

  useEffect(() => {
    let active = true;
    fetchAdminExists().then((exists) => {
      if (!active) return;
      setHasAdmin(exists);
      if (route === '/admin') {
        setAuthMode(exists ? 'login' : 'register');
      } else if (route === '/admin/register' && exists) {
        setAuthMode('login');
      }
    });
    return () => {
      active = false;
    };
  }, [route]);

  useEffect(() => {
    if (route === '/user/register' || route === '/client/register') {
      setAuthMode('register');
    } else if (route === '/admin/register') {
      setAuthMode(hasAdmin ? 'login' : 'register');
    } else if (
      route === '/user/login' ||
      route === '/user' ||
      route === '/client/login' ||
      route === '/admin/login'
    ) {
      setAuthMode('login');
    } else if (route === '/client') {
      setAuthMode('register');
    } else if (route === '/admin') {
      setAuthMode(hasAdmin ? 'login' : 'register');
    }
    setError(null);
  }, [route, hasAdmin]);

  const fullBubbleText = activeRole
    ? ROLE_CONFIG[activeRole].message
    : GENERAL_WELCOME_MESSAGE;

  const [typedText, setTypedText] = useState('');
  const [waveDone, setWaveDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);

  const lastSpokenKeyRef = useRef<string | null>(null);
  const pendingWelcomeSpeechRef = useRef<string | null>(null);
  const speechAttemptIdRef = useRef(0);

  // Form states
  const [name, setName] = useState('');
  const [companyId, setCompanyId] = useState(HIRING_COMPANIES[0].id);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [welcomeEmailPreview, setWelcomeEmailPreview] = useState<WelcomeEmailPreview | null>(null);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTypedText(fullBubbleText);
      return;
    }
    if (!waveDone) {
      setTypedText('');
      return;
    }
    let idx = 0;
    setTypedText('');
    const interval = window.setInterval(() => {
      idx += 1;
      setTypedText(fullBubbleText.slice(0, idx));
      if (idx >= fullBubbleText.length) {
        window.clearInterval(interval);
      }
    }, 22);
    return () => window.clearInterval(interval);
  }, [waveDone, fullBubbleText]);

  const stopBuddyVoice = useCallback(() => {
    speechAttemptIdRef.current += 1;
    pendingWelcomeSpeechRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  const speakBuddyWelcome = useCallback(
    (text: string, options?: { force?: boolean }) => {
      if (voiceMuted && !options?.force) return;
      if (options?.force && voiceMuted) {
        setVoiceMuted(false);
      }

      const attemptId = speechAttemptIdRef.current + 1;
      speechAttemptIdRef.current = attemptId;
      pendingWelcomeSpeechRef.current = null;

      let started = false;
      const result = speakText(text, {
        rate: 1.0,
        pitch: 1.05,
        onStart: () => {
          if (speechAttemptIdRef.current !== attemptId) return;
          started = true;
          pendingWelcomeSpeechRef.current = null;
          setIsSpeaking(true);
        },
        onEnd: () => {
          if (speechAttemptIdRef.current !== attemptId) return;
          setIsSpeaking(false);
        },
        onError: () => {
          if (speechAttemptIdRef.current !== attemptId) return;
          setIsSpeaking(false);
          if (!started) {
            pendingWelcomeSpeechRef.current = text;
          }
        },
      });

      if (!result.started) {
        setIsSpeaking(false);
        return;
      }

      window.setTimeout(() => {
        if (speechAttemptIdRef.current !== attemptId) return;
        const isStillSpeaking =
          typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking;
        if (!started && !isStillSpeaking) {
          pendingWelcomeSpeechRef.current = text;
          setIsSpeaking(false);
        }
      }, 350);
    },
    [voiceMuted]
  );

  // Welcome voice when arriving on /welcome or directly on /user, /client, /admin
  useEffect(() => {
    if (welcomeEmailPreview || (pendingClientUser && !pendingClientUser.approved)) {
      stopBuddyVoice();
      return;
    }
    if (!waveDone) return;

    const welcomeKey = activeRole ?? 'welcome';
    if (lastSpokenKeyRef.current === welcomeKey) return;
    lastSpokenKeyRef.current = welcomeKey;

    const text = activeRole ? ROLE_CONFIG[activeRole].message : GENERAL_WELCOME_MESSAGE;
    speakBuddyWelcome(text);
  }, [
    activeRole,
    waveDone,
    welcomeEmailPreview,
    pendingClientUser,
    speakBuddyWelcome,
    stopBuddyVoice,
  ]);

  // If browser blocked autoplay before user interaction, speak pending welcome on first click/keypress
  useEffect(() => {
    const unlock = (ev: Event) => {
      const pending = pendingWelcomeSpeechRef.current;
      if (!pending || voiceMuted || welcomeEmailPreview || (pendingClientUser && !pendingClientUser.approved)) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (target?.closest('[data-role-card]') || target?.closest('[data-buddy-voice-control]')) {
        return;
      }
      pendingWelcomeSpeechRef.current = null;
      speakBuddyWelcome(pending);
    };
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [voiceMuted, welcomeEmailPreview, pendingClientUser, speakBuddyWelcome]);

  // Cancel speech cleanly on unmount (e.g., when navigating into workspace after login)
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  // Automatic countdown from Welcome Email screen -> Login page (NO session created!)
  useEffect(() => {
    if (!welcomeEmailPreview || redirectCountdown === null) return;
    if (redirectCountdown <= 0) {
      setWelcomeEmailPreview(null);
      setRedirectCountdown(null);
      setPassword('');
      setAuthMode('login');
      if (activeRole) onNavigate(`/${activeRole}/login`);
      return;
    }
    const timer = window.setTimeout(() => {
      setRedirectCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [welcomeEmailPreview, redirectCountdown, activeRole, onNavigate]);

  const handleCopyBubble = () => {
    navigator.clipboard?.writeText(fullBubbleText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleProceedToLoginAfterWelcome = () => {
    setWelcomeEmailPreview(null);
    setRedirectCountdown(null);
    setPassword('');
    setAuthMode('login');
    if (activeRole) {
      onNavigate(`/${activeRole}/login`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!activeRole || submitting) return;

    if (authMode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      const chosenCompany = HIRING_COMPANIES.find((c) => c.id === companyId) || HIRING_COMPANIES[0];
      if (activeRole === 'client' && !chosenCompany) {
        setError('Please select a company.');
        return;
      }
      if (!email.trim() || !email.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (!acceptedTerms) {
        setError('Please accept the Terms of Service and Privacy Policy.');
        return;
      }

      setSubmitting(true);
      const res = await registerAccountApi({
        name,
        email,
        password,
        role: activeRole,
        companyId: activeRole === 'client' ? chosenCompany.id : undefined,
        companyName: activeRole === 'client' ? chosenCompany.name : undefined,
      });
      setSubmitting(false);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      // Compulsory Login: Register NEVER logs in automatically. Show Welcome Email -> redirect to Login.
      if (activeRole === 'admin') {
        setHasAdmin(true);
      }
      setWelcomeEmailPreview(res.welcomeEmail);
      setRedirectCountdown(6);
      setPassword('');
    } else {
      if (!email.trim() || !password) {
        setError('Please enter your email and password.');
        return;
      }
      setSubmitting(true);
      const res = await loginAccountApi({
        email,
        password,
        expectedRole: activeRole,
      });
      setSubmitting(false);

      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.user);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full flex flex-col justify-between px-4 py-6 md:px-10 md:py-10 overflow-x-hidden"
      style={{
        background: 'linear-gradient(135deg, #0b0f17 0%, #111824 100%)',
      }}
    >
      {hasConvexProvider && (
        <LiveAdminExistsBridge
          onChange={(exists) => {
            setHasAdmin(exists);
            if (route === '/admin') {
              setAuthMode(exists ? 'login' : 'register');
            } else if (route === '/admin/register' && exists) {
              setAuthMode('login');
            }
          }}
        />
      )}
      {/* Top minimal navigation */}
      <header className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <Link
          href="/welcome"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white hover:text-[#14b8a6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f17] rounded-lg px-1 py-0.5 active:scale-[0.98] transition-all"
        >
          <TsitWordmarkTile size="sm" />
          <span>TSIT · Vantage ATS</span>
        </Link>
        {activeRole && (
          <Link
            href="/welcome"
            data-role-card
            onClick={() => {
              setWelcomeEmailPreview(null);
              setRedirectCountdown(null);
              lastSpokenKeyRef.current = 'welcome';
              speakBuddyWelcome(GENERAL_WELCOME_MESSAGE);
            }}
            className="text-sm text-[#94a3b8] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f17] rounded-md px-2 py-1 active:scale-[0.98] transition-all cursor-pointer"
          >
            All Roles
          </Link>
        )}
      </header>

      {/* Main Split Layout */}
      <main className="relative z-10 max-w-6xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left: Buddy Robot + Dual Outline Circles + Chat Bubbles */}
        <div className="lg:col-span-6 flex flex-col items-center relative z-10">
          <div className="relative w-full max-w-md flex flex-col items-center">
            <div
              className="pointer-events-none z-0 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 md:w-80 md:h-80 rounded-full border border-teal-400/20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none z-0 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 md:w-[24rem] md:h-[24rem] rounded-full border border-cyan-400/15"
              aria-hidden="true"
            />

            <div className="relative z-10 w-full pointer-events-none">
              <BuddyRobot onWaveFinished={() => setWaveDone(true)} isSpeaking={isSpeaking} />
            </div>

            <div className="relative z-20 w-full max-w-sm mt-2 bg-[#111824] border border-[#222d40] rounded-2xl px-4 py-3.5 shadow-lg">
              <p className="text-sm text-slate-100 leading-relaxed min-h-[2.5rem]">
                {typedText || (waveDone ? fullBubbleText : 'Buddy is waving hello...')}
              </p>
            </div>

            <div className="relative z-20 w-full max-w-sm mt-2.5 flex items-center justify-between bg-[#111824]/90 border border-[#222d40] rounded-xl px-3.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-medium text-[#94a3b8] truncate">Buddy · ATS Guide</span>
                {isSpeaking && (
                  <span className="text-[11px] font-medium text-[#14b8a6] animate-pulse shrink-0">
                    Speaking…
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-buddy-voice-control
                  onClick={() => {
                    if (isSpeaking) {
                      stopBuddyVoice();
                    } else {
                      speakBuddyWelcome(fullBubbleText, { force: true });
                    }
                  }}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    isSpeaking
                      ? 'text-[#14b8a6] bg-[#182132]'
                      : 'text-[#94a3b8] hover:text-white hover:bg-[#182132]'
                  }`}
                  title={isSpeaking ? 'Stop welcome voice' : 'Play welcome voice'}
                  aria-label={isSpeaking ? 'Stop Buddy welcome voice' : 'Play Buddy welcome voice'}
                >
                  {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  data-buddy-voice-control
                  onClick={() => {
                    if (voiceMuted) {
                      setVoiceMuted(false);
                      speakBuddyWelcome(fullBubbleText, { force: true });
                    } else {
                      setVoiceMuted(true);
                      stopBuddyVoice();
                    }
                  }}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    voiceMuted
                      ? 'text-rose-400 bg-[#182132]'
                      : 'text-[#94a3b8] hover:text-white hover:bg-[#182132]'
                  }`}
                  title={voiceMuted ? 'Unmute Buddy voice' : 'Mute Buddy voice'}
                  aria-label={voiceMuted ? 'Unmute Buddy voice' : 'Mute Buddy voice'}
                >
                  {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyBubble}
                  className="p-1.5 rounded-md text-[#94a3b8] hover:text-white hover:bg-[#182132] transition-colors cursor-pointer"
                  title="Copy message"
                  aria-label="Copy Buddy message"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLiked((v) => !v)}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    liked ? 'text-[#14b8a6] bg-[#182132]' : 'text-[#94a3b8] hover:text-white hover:bg-[#182132]'
                  }`}
                  title="Thumbs up"
                  aria-label="Like Buddy message"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!(pendingClientUser && !pendingClientUser.approved) && (
              <div className="relative z-20 w-full flex justify-center">
                <TrustAndNumbersSection />
              </div>
            )}
          </div>
        </div>

        {/* Right: Role Selection OR Welcome Email Preview OR Register / Login Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto relative z-20">
          {pendingClientUser && !pendingClientUser.approved ? (
            <Card className="p-2 shadow-2xl text-center">
              <CardHeader className="items-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
                  <Clock className="w-6 h-6" />
                </div>
                <CardTitle className="text-2xl">
                  {pendingClientUser.approvalStatus === 'rejected'
                    ? 'Partner account not approved'
                    : 'Waiting for approval'}
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed">
                  {pendingClientUser.approvalStatus === 'rejected' ? (
                    <>
                      Your partner company request for{' '}
                      <span className="text-foreground font-medium">
                        {pendingClientUser.companyName || pendingClientUser.name}
                      </span>{' '}
                      was declined by the workspace admin.
                      {pendingClientUser.decisionReason && (
                        <Alert variant="destructive" className="mt-3 text-left">
                          <AlertDescription>Reason: {pendingClientUser.decisionReason}</AlertDescription>
                        </Alert>
                      )}
                    </>
                  ) : (
                    <>
                      Your partner company account for{' '}
                      <span className="text-foreground font-medium">
                        {pendingClientUser.companyName || pendingClientUser.name}
                      </span>{' '}
                      is pending admin review. Once approved, you will immediately access matched candidates.
                    </>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" variant="outline" onClick={onLogout} className="w-full">
                  <LogOut className="w-4 h-4" />
                  Switch account
                </Button>
              </CardContent>
            </Card>
          ) : welcomeEmailPreview ? (
            /* Welcome Email Preview after Registration -> redirects to Login */
            <Card className="border-primary/40 shadow-2xl">
              <CardHeader className="flex-row items-start gap-3 space-y-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <CardTitle className="text-lg">Account Created — Welcome Email Sent</CardTitle>
                  <CardDescription className="mt-1">
                    No active session was started. Please sign in with your email and password to enter the portal.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden shadow-md">
                  <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-rose-500" />
                      Welcome Email Preview
                    </span>
                    <span className="text-[11px] text-slate-500">Just now</span>
                  </div>
                  <div className="p-4 space-y-2.5 text-xs">
                    <p className="font-bold text-slate-900 text-sm">{welcomeEmailPreview.subject}</p>
                    <p className="text-slate-600">
                      From: <span className="font-medium text-slate-800">{welcomeEmailPreview.from}</span>
                    </p>
                    <p className="text-slate-600">
                      To: <span className="font-medium text-slate-800">{welcomeEmailPreview.to}</span>
                    </p>
                    <pre className="pt-2 border-t border-slate-100 whitespace-pre-wrap font-sans text-slate-700 leading-relaxed">
                      {welcomeEmailPreview.body}
                    </pre>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleProceedToLoginAfterWelcome}
                  className="w-full bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                >
                  Continue to Login
                  {redirectCountdown !== null && <span className="tabular-nums">({redirectCountdown}s)</span>}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          ) : !activeRole ? (
            /* /welcome Role Cards */
            <Card className="p-2 shadow-2xl">
              <CardHeader>
                <CardTitle className="text-2xl">
                  Welcome to <span className="text-primary">ATS!</span>
                </CardTitle>
                <CardDescription className="text-sm">
                  Select your workspace role to register or log in.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                {(['user', 'client', 'admin'] as UserRole[]).map((roleKey) => {
                  const cfg = ROLE_CONFIG[roleKey];
                  const Icon = cfg.icon;
                  const registerPath = `/${roleKey}/register`;
                  const loginPath = `/${roleKey}/login`;
                  const showAdminLoginOnly = roleKey === 'admin' && hasAdmin;
                  const showAdminRegisterOnly = roleKey === 'admin' && !hasAdmin;

                  return (
                    <div
                      key={roleKey}
                      data-role-card
                      className="w-full text-left p-4 rounded-xl bg-secondary border border-border hover:border-primary/60 transition-all space-y-3"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-lg bg-card border border-border flex items-center justify-center text-primary shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">{cfg.label}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                            {cfg.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {(!showAdminLoginOnly || showAdminRegisterOnly) && (
                          <Button
                            asChild
                            size="sm"
                            className="flex-1 bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e] hover:brightness-105"
                          >
                            <Link
                              href={registerPath}
                              onClick={() => {
                                lastSpokenKeyRef.current = roleKey;
                                speakBuddyWelcome(ROLE_CONFIG[roleKey].message);
                              }}
                            >
                              Register
                            </Link>
                          </Button>
                        )}
                        {(!showAdminRegisterOnly || showAdminLoginOnly) && (
                          <Button
                            asChild
                            variant={roleKey === 'admin' ? 'default' : 'outline'}
                            size="sm"
                            className={
                              roleKey === 'admin'
                                ? 'flex-1 bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e] hover:brightness-105'
                                : 'flex-1 border-border bg-card hover:bg-card/80'
                            }
                          >
                            <Link
                              href={loginPath}
                              onClick={() => {
                                lastSpokenKeyRef.current = roleKey;
                                speakBuddyWelcome(ROLE_CONFIG[roleKey].message);
                              }}
                            >
                              Log in
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : (
            /* /user/login, /user/register, /client/login, /client/register, /admin/login, /admin/register Auth Form Card */
            <Card className="p-2 shadow-2xl transition-all">
              <CardHeader>
                <CardTitle className="text-2xl">
                  Welcome to ATS, <span className="text-primary">{ROLE_CONFIG[activeRole].label}!</span>
                </CardTitle>
                <CardDescription className="text-sm">
                  {authMode === 'register'
                    ? 'Create your account, then sign in with email and password'
                    : 'Sign in with your email and password to access your private workspace'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                {!(activeRole === 'admin' && hasAdmin) && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-background border border-border">
                    <Button
                      type="button"
                      variant={authMode === 'login' ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => {
                        setAuthMode('login');
                        setError(null);
                        onNavigate(`/${activeRole}/login`);
                      }}
                    >
                      Log in
                    </Button>
                    <Button
                      type="button"
                      variant={authMode === 'register' ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => {
                        setAuthMode('register');
                        setError(null);
                        onNavigate(`/${activeRole}/register`);
                      }}
                    >
                      Register
                    </Button>
                  </div>
                )}

                {activeRole === 'admin' && hasAdmin && (
                  <Alert>
                    <Users className="w-4 h-4" />
                    <AlertDescription>
                      Workspace admin already configured. Sign in with your admin credentials.
                    </AlertDescription>
                  </Alert>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {authMode === 'register' && (
                    <div className="space-y-1.5">
                      <Label htmlFor="auth-full-name" className="text-xs text-muted-foreground">
                        Full Name
                      </Label>
                      <div className="relative">
                        <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <Input
                          id="auth-full-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter your full name"
                          className="pl-10 h-10 bg-secondary"
                        />
                      </div>
                    </div>
                  )}

                  {authMode === 'register' && activeRole === 'client' && (
                    <div className="space-y-1.5">
                      <Label htmlFor="auth-company-id" className="text-xs text-muted-foreground">
                        Company (10 Hiring Partners)
                      </Label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          id="auth-company-id"
                          value={companyId}
                          onChange={(e) => setCompanyId(e.target.value)}
                          className="w-full h-10 pl-10 pr-4 rounded-lg bg-secondary border border-input text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                          {HIRING_COMPANIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.industry})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="auth-email" className="text-xs text-muted-foreground">
                      Email Address
                    </Label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <Input
                        id="auth-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="pl-10 h-10 bg-secondary"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="auth-password" className="text-xs text-muted-foreground">
                      Password
                    </Label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <Input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="pl-10 pr-10 h-10 bg-secondary"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {authMode === 'register' && (
                    <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
                      <Checkbox
                        id="auth-terms"
                        checked={acceptedTerms}
                        onCheckedChange={(checked) => setAcceptedTerms(Boolean(checked))}
                        className="mt-0.5"
                      />
                      <label htmlFor="auth-terms" className="cursor-pointer select-none leading-relaxed">
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('terms')}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          Terms of Service
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('privacy')}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </label>
                    </div>
                  )}

                  {error && (
                    <Alert variant="destructive" className="py-2.5">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-10 bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e] hover:shadow-[0_0_22px_rgba(20,184,166,0.45)]"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {authMode === 'register' ? 'Create Account' : 'Sign In'}
                  </Button>
                </form>

                {!(activeRole === 'admin' && hasAdmin) && (
                  <p className="text-center text-xs text-muted-foreground">
                    {authMode === 'register' ? (
                      <>
                        Already have an account?{' '}
                        <Link
                          href={`/${activeRole}/login`}
                          onClick={() => {
                            setAuthMode('login');
                            setError(null);
                          }}
                          className="text-primary font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6] rounded px-1 cursor-pointer"
                        >
                          Log in
                        </Link>
                      </>
                    ) : (
                      <>
                        Need an account?{' '}
                        <Link
                          href={`/${activeRole}/register`}
                          onClick={() => {
                            setAuthMode('register');
                            setError(null);
                          }}
                          className="text-primary font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6] rounded px-1 cursor-pointer"
                        >
                          Register
                        </Link>
                      </>
                    )}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </main>

      {/* Quiet Legal Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground pt-4 border-t border-border/50">
        <span>Vantage ATS · Verified Career &amp; AI Interview Platform</span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="text-primary hover:underline cursor-pointer"
          >
            Terms of Service
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="text-primary hover:underline cursor-pointer"
          >
            Privacy Policy
          </button>
        </div>
      </footer>

      <Dialog open={Boolean(legalModal)} onOpenChange={(open) => !open && setLegalModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </DialogTitle>
            <DialogDescription className="pt-2 text-sm text-muted-foreground leading-relaxed">
              {legalModal === 'terms'
                ? 'Vantage ATS processes only the resume and profile data you explicitly provide and performs real-time checks.'
                : 'Every user query, resume file, verification, match score, and interview is strictly isolated to your authenticated user ID. No other candidates are ever shown to user accounts.'}
            </DialogDescription>
          </DialogHeader>
          <Button
            type="button"
            onClick={() => setLegalModal(null)}
            className="w-full bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
          >
            Close
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
