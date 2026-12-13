import { AsyncLocalStorage } from 'async_hooks';
import crypto from 'crypto';
import { Pool } from 'pg';
import { APIError, betterAuth } from 'better-auth';
import { memoryAdapter, type MemoryDB } from 'better-auth/adapters/memory';
import { getMigrations } from 'better-auth/db/migration';
import { bearer } from 'better-auth/plugins';
import type { AuthUser, UserRole } from '../types/ats';

export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
export const STANDARD_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const IS_VERCEL = Boolean(process.env.VERCEL);
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || IS_VERCEL;

export interface RegisterContextPayload {
  role: UserRole;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  companyId?: string;
  organization?: string;
}

export interface LoginContextPayload {
  expectedRole?: UserRole;
  ip?: string;
  userAgent?: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  token?: string;
  expiresAt: Date | string;
  createdAt: Date | string;
  updatedAt?: Date | string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface BetterAuthUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  role?: string | null;
  approvalStatus?: string | null;
  companyId?: string | null;
  organization?: string | null;
}

interface AuthEventHooks {
  onSessionCreated?: (
    session: AuthSessionRecord,
    user: BetterAuthUserRecord,
    meta?: LoginContextPayload
  ) => Promise<void> | void;
  onSessionDeleted?: (
    session: AuthSessionRecord,
    user?: BetterAuthUserRecord | null
  ) => Promise<void> | void;
}

export const registerContextStorage = new AsyncLocalStorage<RegisterContextPayload>();
export const loginContextStorage = new AsyncLocalStorage<LoginContextPayload>();

const globalForAuth = globalThis as typeof globalThis & {
  __vantageAuthEventHooks?: AuthEventHooks;
  __vantageInMemoryAuthDb?: MemoryDB;
  __vantageAuthSecret?: string;
};

const authEventHooks: AuthEventHooks =
  globalForAuth.__vantageAuthEventHooks ?? (globalForAuth.__vantageAuthEventHooks = {});

export function setAuthEventHooks(hooks: AuthEventHooks) {
  authEventHooks.onSessionCreated = hooks.onSessionCreated;
  authEventHooks.onSessionDeleted = hooks.onSessionDeleted;
}

function getInMemoryAuthDb(): MemoryDB {
  if (!globalForAuth.__vantageInMemoryAuthDb) {
    globalForAuth.__vantageInMemoryAuthDb = {
      user: [],
      session: [],
      account: [],
      verification: [],
    };
  }
  return globalForAuth.__vantageInMemoryAuthDb;
}

function normalizeOrigin(raw: string | undefined): string | null {
  const val = (raw || '').trim().replace(/^["']|["']$/g, '');
  if (!val || /\s/.test(val)) return null;
  const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase();
    const isRealHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.includes('.');
    if (!isRealHost) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function extractHost(raw: string | undefined): string | null {
  const origin = normalizeOrigin(raw);
  if (!origin) return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

export function getAllowedOriginsAndHosts(): {
  fallbackUrl: string;
  allowedHosts: string[];
  trustedOrigins: string[];
} {
  const envOrigins = [
    normalizeOrigin(process.env.APP_URL),
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    normalizeOrigin(process.env.VERCEL_URL),
  ].filter((x): x is string => Boolean(x));

  const fallbackUrl =
    envOrigins[0] ||
    (IS_VERCEL ? 'https://vantage-ats.vercel.app' : 'http://localhost:3000');

  const allowedHosts = Array.from(
    new Set(
      [
        'localhost:3000',
        '127.0.0.1:3000',
        '*.vercel.app',
        '*.run.app',
        '*.onrender.com',
        '*.googleusercontent.com',
        '*.usercontent.goog',
        '*.aistudio.google.com',
        extractHost(process.env.APP_URL),
        extractHost(process.env.VERCEL_PROJECT_PRODUCTION_URL),
        extractHost(process.env.VERCEL_URL),
      ].filter((x): x is string => Boolean(x))
    )
  );

  const trustedOrigins = Array.from(
    new Set([
      ...envOrigins,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://*.vercel.app',
      'https://*.run.app',
      'https://*.onrender.com',
      'https://*.googleusercontent.com',
      'https://*.usercontent.goog',
      'https://*.aistudio.google.com',
    ])
  );

  return { fallbackUrl, allowedHosts, trustedOrigins };
}

function sanitizePostgresConnectionString(raw: string | undefined): string | null {
  let val = (raw || '').trim();
  if (!val) return null;

  if (/^psql\s+/i.test(val)) {
    val = val.replace(/^psql\s+/i, '').trim();
  }

  if (
    (val.startsWith("'") && val.endsWith("'")) ||
    (val.startsWith('"') && val.endsWith('"'))
  ) {
    val = val.slice(1, -1).trim();
  }

  if (!/^postgres(?:ql)?:\/\//i.test(val)) {
    return null;
  }

  try {
    const parsed = new URL(val);
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'base' || /\s/.test(host)) {
      return null;
    }
    return val;
  } catch {
    return null;
  }
}

function resolvePostgresDatabaseUrl(): {
  url: string | null;
  hasInvalidEnv: boolean;
} {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL,
  ];
  let sawNonEmpty = false;
  for (const candidate of candidates) {
    const trimmed = (candidate || '').trim();
    if (!trimmed) continue;
    sawNonEmpty = true;
    const sanitized = sanitizePostgresConnectionString(trimmed);
    if (sanitized) {
      return { url: sanitized, hasInvalidEnv: false };
    }
  }
  return { url: null, hasInvalidEnv: sawNonEmpty };
}

const resolvedDatabaseConfig = resolvePostgresDatabaseUrl();

let pgPool: Pool | null = null;
if (resolvedDatabaseConfig.url) {
  const dbUrl = resolvedDatabaseConfig.url;
  const isLocalPg = /localhost|127\.0\.0\.1/.test(dbUrl);
  const sslDisabled = /sslmode=disable/i.test(dbUrl);
  pgPool = new Pool({
    connectionString: dbUrl,
    max: 5,
    ssl: !isLocalPg && !sslDisabled ? { rejectUnauthorized: false } : undefined,
  });
  pgPool.on('error', (err) => {
    console.error('[Better Auth PG Pool] Unexpected idle client error:', err.message);
  });
}

async function countAdminsDirect(): Promise<number> {
  if (pgPool) {
    const res = await pgPool.query('SELECT COUNT(*)::int AS cnt FROM "user" WHERE "role" = $1', [
      'admin',
    ]);
    return Number(res.rows[0]?.cnt || 0);
  }
  const db = getInMemoryAuthDb();
  return (db.user || []).filter((u) => (u as { role?: string }).role === 'admin').length;
}

async function findUserByIdDirect(userId: string): Promise<BetterAuthUserRecord | null> {
  if (!userId) return null;
  if (pgPool) {
    const res = await pgPool.query('SELECT * FROM "user" WHERE "id" = $1 LIMIT 1', [userId]);
    return (res.rows[0] as BetterAuthUserRecord | undefined) || null;
  }
  const db = getInMemoryAuthDb();
  return (
    ((db.user || []).find((u) => (u as { id?: string }).id === userId) as
      | BetterAuthUserRecord
      | undefined) || null
  );
}

const AUTH_SECRET =
  (process.env.BETTER_AUTH_SECRET || process.env.SESSION_SECRET || '').trim() ||
  globalForAuth.__vantageAuthSecret ||
  (globalForAuth.__vantageAuthSecret = crypto.randomBytes(32).toString('hex'));

const { fallbackUrl, allowedHosts, trustedOrigins } = getAllowedOriginsAndHosts();
const USE_HTTPS_COOKIES = IS_PRODUCTION || fallbackUrl.startsWith('https://');

const databaseOption = pgPool ? pgPool : memoryAdapter(getInMemoryAuthDb());

export const auth = betterAuth({
  appName: 'Vantage ATS',
  database: databaseOption as Pool,
  secret: AUTH_SECRET,
  baseURL: {
    allowedHosts,
    fallback: fallbackUrl,
  },
  basePath: '/api/auth',
  trustedOrigins,
  disabledPaths: ['/sign-up/email', '/sign-in/email'],
  plugins: [bearer()],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: false,
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        defaultValue: 'user',
        input: false,
      },
      approvalStatus: {
        type: 'string',
        defaultValue: 'approved',
        input: false,
      },
      companyId: {
        type: 'string',
        required: false,
        input: false,
      },
      organization: {
        type: 'string',
        required: false,
        input: false,
      },
    },
  },
  session: {
    expiresIn: STANDARD_SESSION_TTL_SECONDS,
    updateAge: 24 * 60 * 60,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
    customRules: {
      '/sign-in/email': { window: 60, max: 15 },
      '/sign-up/email': { window: 60, max: 15 },
    },
  },
  advanced: {
    trustedProxyHeaders: true,
    useSecureCookies: USE_HTTPS_COOKIES,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: USE_HTTPS_COOKIES ? 'none' : 'lax',
      partitioned: USE_HTTPS_COOKIES,
      path: '/',
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const ctx = registerContextStorage.getStore();
          const role: UserRole =
            ctx?.role === 'admin' || ctx?.role === 'client' ? ctx.role : 'user';
          const approvalStatus =
            ctx?.approvalStatus || (role === 'client' ? 'pending' : 'approved');

          if (role === 'admin') {
            const adminCount = await countAdminsDirect();
            if (adminCount > 0) {
              throw new APIError('BAD_REQUEST', {
                message: 'An Admin account already exists for this workspace. Please sign in.',
              });
            }
          }

          return {
            data: {
              ...user,
              role,
              approvalStatus,
              companyId: ctx?.companyId ?? undefined,
              organization: ctx?.organization ?? undefined,
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const dbUser = await findUserByIdDirect(session.userId);
          const loginCtx = loginContextStorage.getStore();
          const userRole: UserRole =
            dbUser?.role === 'admin' || dbUser?.role === 'client' ? dbUser.role : 'user';

          if (loginCtx?.expectedRole && userRole !== loginCtx.expectedRole) {
            throw new APIError('UNAUTHORIZED', {
              message: `This email is registered as ${userRole}. Please sign in on the ${userRole} portal.`,
            });
          }

          if (userRole === 'admin') {
            return {
              data: {
                ...session,
                expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000),
              },
            };
          }

          return { data: session };
        },
        after: async (session) => {
          if (!authEventHooks.onSessionCreated) return;
          const dbUser = await findUserByIdDirect(session.userId);
          if (dbUser) {
            await authEventHooks.onSessionCreated(
              session as unknown as AuthSessionRecord,
              dbUser,
              loginContextStorage.getStore()
            );
          }
        },
      },
      delete: {
        before: async (session) => {
          if (!authEventHooks.onSessionDeleted) return;
          const dbUser = session?.userId ? await findUserByIdDirect(session.userId) : null;
          await authEventHooks.onSessionDeleted(
            session as unknown as AuthSessionRecord,
            dbUser
          );
        },
      },
    },
  },
});

let migrationPromise: Promise<void> | null = null;
let readyNoticeLogged = false;

export async function ensureAuthReady(): Promise<void> {
  if (IS_VERCEL && !resolvedDatabaseConfig.url) {
    throw new Error(
      resolvedDatabaseConfig.hasInvalidEnv
        ? 'Invalid DATABASE_URL configuration. Expected a PostgreSQL connection URL starting with "postgresql://" or "postgres://".'
        : 'DATABASE_URL environment variable is required on Vercel for Better Auth PostgreSQL persistence.'
    );
  }
  if (!pgPool) {
    if (!readyNoticeLogged) {
      readyNoticeLogged = true;
      console.log('[Better Auth] Using in-memory session & user store (zero local files).');
    }
    return;
  }
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const { runMigrations } = await getMigrations(auth.options);
      await runMigrations();
      if (!readyNoticeLogged) {
        readyNoticeLogged = true;
        console.log('[Better Auth] PostgreSQL auth tables ready.');
      }
    })().catch((err) => {
      migrationPromise = null;
      throw err;
    });
  }
  await migrationPromise;
}

export function mapBetterAuthUserToAuthUser(
  raw: BetterAuthUserRecord,
  profileExtras?: Partial<AuthUser>
): AuthUser {
  const role: UserRole =
    raw.role === 'admin' || raw.role === 'client' ? raw.role : 'user';
  const approvalStatus: AuthUser['approvalStatus'] =
    raw.approvalStatus === 'pending' ||
    raw.approvalStatus === 'approved' ||
    raw.approvalStatus === 'rejected'
      ? raw.approvalStatus
      : role === 'client'
      ? 'pending'
      : 'approved';

  const createdAtIso =
    raw.createdAt instanceof Date
      ? raw.createdAt.toISOString()
      : typeof raw.createdAt === 'string'
      ? raw.createdAt
      : new Date().toISOString();

  return {
    id: raw.id,
    name: raw.name,
    email: raw.email,
    role,
    companyId: raw.companyId ?? profileExtras?.companyId,
    companyName: raw.organization ?? profileExtras?.companyName,
    approved: approvalStatus === 'approved' && role !== 'client' ? true : approvalStatus === 'approved',
    approvalStatus,
    decisionReason: profileExtras?.decisionReason,
    decidedBy: profileExtras?.decidedBy,
    decidedAt: profileExtras?.decidedAt,
    createdAt: createdAtIso,
    lastLoginAt: profileExtras?.lastLoginAt,
    lastLogoutAt: profileExtras?.lastLogoutAt,
    loginCount: profileExtras?.loginCount ?? 0,
    preferredName: profileExtras?.preferredName,
    namePronunciation: profileExtras?.namePronunciation,
    preferredVoiceUri: profileExtras?.preferredVoiceUri,
  };
}

export async function getBetterAuthSessionFromRequest(req: Request): Promise<{
  user: BetterAuthUserRecord;
  session: AuthSessionRecord;
} | null> {
  await ensureAuthReady();
  const result = await auth.api.getSession({
    headers: req.headers,
  });
  if (!result || !result.user || !result.session) return null;
  return {
    user: result.user as unknown as BetterAuthUserRecord,
    session: result.session as unknown as AuthSessionRecord,
  };
}

export async function countBetterAuthAdmins(): Promise<number> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  return await authCtx.adapter.count({
    model: 'user',
    where: [{ field: 'role', value: 'admin' }],
  });
}

export async function findBetterAuthUserByEmail(
  email: string
): Promise<BetterAuthUserRecord | null> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  return (await authCtx.adapter.findOne({
    model: 'user',
    where: [{ field: 'email', value: email.trim().toLowerCase() }],
  })) as BetterAuthUserRecord | null;
}

export async function findBetterAuthUserById(
  id: string
): Promise<BetterAuthUserRecord | null> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  return (await authCtx.adapter.findOne({
    model: 'user',
    where: [{ field: 'id', value: id }],
  })) as BetterAuthUserRecord | null;
}

export async function listAllBetterAuthUsers(): Promise<BetterAuthUserRecord[]> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  const rows = await authCtx.adapter.findMany({
    model: 'user',
    limit: 5000,
  });
  return rows as unknown as BetterAuthUserRecord[];
}

export async function updateBetterAuthUserApproval(
  userId: string,
  approvalStatus: 'pending' | 'approved' | 'rejected'
): Promise<void> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  await authCtx.adapter.update({
    model: 'user',
    where: [{ field: 'id', value: userId }],
    update: { approvalStatus },
  });
}

export async function revokeAllBetterAuthSessions(): Promise<number> {
  await ensureAuthReady();
  const authCtx = await auth.$context;
  return await authCtx.adapter.deleteMany({
    model: 'session',
    where: [],
  });
}

export function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers.get('x-forwarded-proto') || '').toLowerCase();
  if (proto.split(',').some((p) => p.trim() === 'https')) return true;
  const origin = String(
    req.headers.get('origin') || req.headers.get('referer') || req.url || ''
  ).toLowerCase();
  if (origin.startsWith('https://')) return true;
  const host = String(req.headers.get('host') || '');
  return USE_HTTPS_COOKIES && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

export function rewriteSessionCookiesForRequest(
  setCookieHeaders: string[],
  req: Request,
  role?: UserRole
): string[] {
  const https = isHttpsRequest(req);
  return setCookieHeaders.map((cookieStr) => {
    let next = cookieStr;
    if (role === 'admin' && /session_token/i.test(next)) {
      if (/Max-Age=\d+/i.test(next)) {
        next = next.replace(/Max-Age=\d+/gi, `Max-Age=${ADMIN_SESSION_TTL_SECONDS}`);
      } else {
        next = `${next}; Max-Age=${ADMIN_SESSION_TTL_SECONDS}`;
      }
    }
    if (https) {
      if (!/;\s*HttpOnly\b/i.test(next)) next = `${next}; HttpOnly`;
      if (!/;\s*Path=/i.test(next)) next = `${next}; Path=/`;
      if (/;\s*SameSite=[^;]+/i.test(next)) {
        next = next.replace(/;\s*SameSite=[^;]+/gi, '; SameSite=None');
      } else {
        next = `${next}; SameSite=None`;
      }
      if (!/;\s*Secure\b/i.test(next)) next = `${next}; Secure`;
      if (!/;\s*Partitioned\b/i.test(next)) next = `${next}; Partitioned`;
    } else {
      if (/;\s*SameSite=None/i.test(next)) {
        next = next.replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
      }
      next = next.replace(/;\s*Partitioned\b/gi, '');
    }
    return next;
  });
}

export function rewriteAdminCookieMaxAge(
  setCookieHeaders: string[],
  role: UserRole
): string[] {
  if (role !== 'admin') return setCookieHeaders;
  return setCookieHeaders.map((cookieStr) => {
    if (!/session_token/i.test(cookieStr)) return cookieStr;
    if (/Max-Age=\d+/i.test(cookieStr)) {
      return cookieStr.replace(/Max-Age=\d+/gi, `Max-Age=${ADMIN_SESSION_TTL_SECONDS}`);
    }
    return `${cookieStr}; Max-Age=${ADMIN_SESSION_TTL_SECONDS}`;
  });
}
