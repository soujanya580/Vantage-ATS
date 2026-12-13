# Vantage ATS

AI-assisted Applicant Tracking System built with Next.js, React, Better Auth, Convex, Inngest, Mastra, and Google Gemini.

## Architecture
- **Frontend and API**: Next.js 16 (App Router) with React 19. Pages live in `app/`, and all backend routes are Next.js route handlers in `app/api/*`.
- **Authentication**: [Better Auth](https://www.better-auth.com/) with compulsory login, HTTP-only cookies, 8-hour admin session TTL, 7-day standard user/client TTL, and PostgreSQL (`pg.Pool`, max 5 connections) through `DATABASE_URL`. Without `DATABASE_URL`, an in-memory store is used and accounts are lost on restart.
- **Database & File Storage**: Convex (`convex/schema.ts`, `convex/ats.ts`) stores application data and resume files.
- **Background workflows**: Inngest functions (`src/inngest`), served at `/api/inngest`.
- **AI**: Mastra agents (`src/mastra`) for profile verification, interview evaluation and hiring decisions, using Google Gemini.

## Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your values:
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_URL`, `SERVICE_KEY`, `CONVEX_SERVICE_KEY`
   - `BETTER_AUTH_SECRET` (optional locally; required in production)
   - `DATABASE_URL` (optional locally; accounts are kept in memory when omitted)
   - `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` (production)
3. Start Convex in one terminal:
   ```bash
   npx convex dev
   ```
4. Start the dev server in another terminal (port `3000`):
   ```bash
   npm run dev
   ```

## Deploying to Vercel
1. Provision a PostgreSQL database (Neon, Supabase, Vercel Postgres, etc.) and a Convex deployment.
2. Push Convex schema and functions (`npx convex deploy`), and set `SERVICE_KEY` in Convex environment variables.
3. Configure Vercel Project Environment Variables:
   - `DATABASE_URL` — PostgreSQL connection string for Better Auth
   - `BETTER_AUTH_SECRET` — Random 32+ character secret
   - `CRON_SECRET` — Secret used by Vercel Cron (`GET /api/cron/missed-interviews`)
   - `GEMINI_API_KEY` — Google Gemini API key
   - `NEXT_PUBLIC_CONVEX_URL` & `CONVEX_URL` — Convex deployment URL
   - `SERVICE_KEY` and `CONVEX_SERVICE_KEY` — Matching server-only Convex mutation key
   - `INNGEST_EVENT_KEY` & `INNGEST_SIGNING_KEY` — Inngest keys
   - `APP_URL` — Optional custom domain (`https://...`); `VERCEL_PROJECT_PRODUCTION_URL` and `VERCEL_URL` are automatically trusted.
4. Deploy with Vercel. It detects Next.js automatically, and `vercel.json` schedules the daily missed-interviews cron.

## Health Endpoints
- `GET /api/health` — Basic API health
- `GET /api/convex/health` — Convex connectivity check
- `GET /api/health/gemini` — Gemini API configuration status
