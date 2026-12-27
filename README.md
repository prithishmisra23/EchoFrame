# 🎙️ EchoFrame — Universal Event Hosting & Management Platform

> **Multilingual AI Event Hosting & Operations OS for Personal Celebrations and Professional Event Agencies**  
> Stack: Next.js 16 (App Router) · TypeScript · Zod · Sarvam AI (`saaras:v3` / `saarika:v2.5` STT, `sarvam-105b` Intelligence, `bulbul:v4-flash` TTS) · Supabase Postgres

---

## 🌟 Overview

**EchoFrame** is a dual-mode Universal Event Platform powered by **Sarvam AI** across 11 Indian languages (`en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`).

Whether you are hosting an intimate family birthday from your living room or running a multi-client corporate event & decoration agency, EchoFrame adapts its workspace, navigation, AI Stage Host, and public guest portal to your account scope (`personal` or `business`).

**Flagship demos included**:
- *Think for Bharat 1.0* — national 24-hour AI hackathon across 4 halls with speakers, volunteers, vendors, incidents, and Q&A.
- Personal & Business sample events with clients, decoration boards, budget trackers, and live QR guest portals.

---

## 🔀 Dual Modes: Personal Event Hosting vs. Business Event Management

### 1. 🎉 Personal Event Hosting (`accountType: 'personal'`)
Designed for individuals and families hosting birthdays, anniversaries, small weddings, engagements, housewarmings, house parties, religious gatherings, and college events:
- **Natural-Language Personal Event Studio** (`PersonalEventStudio` → `POST /api/intelligence/plan-event`): Describe your celebration in plain words (or pick quick starter chips across 11 categories) to generate an editable event blueprint.
- **10-Part Editable AI Planner**: Produces structured, editable suggestions (`isSuggestedOnly: true`, never fabricating confirmed vendor quotes or bookings):
  1. Timeline Suggestions
  2. Hosting Script
  3. Welcome Message
  4. Guest Engagement Activities
  5. Games & Entertainment
  6. Announcement Schedule
  7. Preparation Checklist
  8. Shopping & Vendor Needs
  9. Event-Day Checklist
  10. Post-Event Follow-Ups
- **Hosting Personalities**: Supports 6 universal hosting personas (`professional_emcee`, `friendly_casual`, `energetic_entertaining`, `elegant_formal`, `traditional_indian`, `minimal_speaking`) plus legacy presets (`warm_conversational`, `energetic_mc`, `concise_professional`).
- **Introvert Mode / "Host Without Speaking"** (`IntrovertModeConfig`): Enables quiet/minimal-speaking AI hosting (`speakingFrequency: 'minimal' | 'balanced' | 'proactive'`, `quietMode`, `autoRespondToGuests`, `preferWrittenConfirmations`), scheduled auto-announcement intervals, and 1-tap celebration cues (*Welcome*, *Cake Cutting*, *Dinner*, *Games*, *Closing*) via `POST /api/intelligence/host-turn`.
- **QR Public Guest Portal** (`/event/[id]`): Unauthenticated mobile-ready guest page served by `GET /api/public/events/[id]` and `POST /api/public/events/[id]/qa`, with per-event `PublicPortalConfig` visibility toggles and downloadable PNG QR codes (`QrShareDialog`).

### 2. 🏢 Business Event Management (`accountType: 'business'`)
Designed for event planners, wedding/decoration companies, and production teams managing multiple clients and venues:
- **Business Dashboard** (`BusinessDashboard`): Portfolio KPIs across active clients, live/upcoming events, financial totals, open incidents, and conflict alerts.
- **Client Management** (`ClientManager`): Agency CRM storing client contacts, company details, requirements, communication notes, project lifecycle statuses (`enquiry` → `proposal` → `confirmed` → `in_progress` → `completed`), and linked events.
- **18-Category Vendor Management** (`VendorManager`): Tracks vendors across 18 categories (*Decoration*, *Catering*, *Photography*, *Videography*, *Sound*, *Lighting*, *Furniture*, *Flowers*, *Transportation*, *Entertainment*, *Security*, *Venue*, *AV/Projector*, *Fiber Wi-Fi*, *Signage*, *Power & Backup*, *Hospitality*, *Other*), including quotation amounts, booking status (`shortlisted` → `quoted` → `booked` → `confirmed` → `completed` / `cancelled`), payment status, deliverables, and delivery status.
- **Decoration Planner with Image Reference Uploads** (`DecorationPlanner`): Area-by-area decor specs (Stage, Entrance, Table, Floral, Lighting, Backdrop, Seating, Props), color palettes, item lists, vendor assignments, internal notes, and authenticated reference image uploads via `POST /api/uploads/decoration` (validates PNG/JPEG/WEBP MIME types, magic bytes, and 2MB max size).
- **Budget Tracker** (`BudgetManager` + `computeBudgetSummary`): Tracks itemized `BudgetItem` entries across estimated cost, quoted amount, actual expenditure, advance paid, and outstanding balance.
- **Team & Role Permissions (RBAC)**: Server-enforced workspace isolation and permissions (`owner`, `admin`, `coordinator`, `stage_manager`, `viewer`) via `verifyServerAuth` and `requireEventAccess` in `src/lib/server/auth.ts`.
- **Operations Control Tower & Voice-to-Operations**:
  - **Voice Inbox** (`POST /api/intelligence/command`): Converts natural-language or voice operational updates into structured intent, resolves entities, runs deterministic conflict checks (`src/lib/conflict-engine.ts`), and stages schedule shifts, incidents, tasks, and draft announcements behind a human approval gate.
  - **Operations Hub**: Incident lifecycle (`REPORTED` → `TRIAGED` → `ASSIGNED` → `IN_PROGRESS` → `RESOLVED` → `VERIFIED`), task dependencies (`POST /api/tasks/approve`), Event Health Score, and `AutopilotBriefing`.
  - **Autonomous AI Stage Host**: Live voice loop (`getUserMedia` + Web Audio VAD → `/api/sarvam/stt` → `/api/intelligence/host-turn` → `/api/sarvam/tts` → `setSinkId` speaker routing) with Emergency Stop, Human Takeover, and Announcement PA Queue (`draft → approved → played`).

---

## ⚙️ Environment Variables & Security Model

### 1. Environment Variables
Configure `.env.local` for local development or set these in your production environment:

```env
# Required for Production Auth & Postgres Persistence
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# Required for Live Sarvam AI (STT, LLM sarvam-105b, TTS bulbul:v4-flash)
SARVAM_API_KEY=sk_your_sarvam_key_here

# Optional: Distributed Rate Limiting (recommended for multi-instance/serverless production)
# Falls back to single-instance in-memory rate limiting when omitted.
UPSTASH_REDIS_REST_URL=https://your-upstash-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_upstash_token_here

# Offline / CI Testing Mode (forces deterministic local mocks; zero live Sarvam API calls)
ECHOFRAME_MOCK_SARVAM=true
```

### 2. Production Fail-Closed Auth vs. Local Dev Mode
| Environment | Auth Behavior | Persistence |
|---|---|---|
| **Production (`NODE_ENV=production`) with Supabase configured** | Validates `Authorization: Bearer <jwt>` via Supabase `auth.getUser(token)`. Client-supplied API key overrides are ignored. | Supabase Postgres (with RLS) |
| **Production (`NODE_ENV=production`) WITHOUT Supabase** | **Fails closed**: `/api/events`, `/api/events/[id]`, `/api/uploads/decoration`, `/login`, and `/signup` reject `local_dev` accounts (`401` / `supabase_required`). | N/A (protected routes fail closed) |
| **Development / Test (`NODE_ENV !== 'production'`) without Supabase** | Supports `local_dev` accounts (`x-echoframe-dev-user` header on API routes, `localStorage` sessions in browser) for offline testing. | `.echoframe-data/store.json` (server) + `localStorage` (client) |

> **Offline / Zero-Key Sarvam Mode**: When `ECHOFRAME_MOCK_SARVAM=true` (or `SARVAM_API_KEY` is unset), all `/api/intelligence/*` and `/api/sarvam/*` endpoints run deterministic local planners/responses (`provider: 'fallback'` or `'simulation'`) with zero external API calls.

---

## 🗄️ Database Migrations (Supabase)

Run all four migrations **in order** in the Supabase SQL Editor (or via Supabase CLI):

1. [`supabase/migrations/001_echoframe_schema.sql`](supabase/migrations/001_echoframe_schema.sql) — Core `projects`, `agents`, `tasks`, and `activity_logs` tables.
2. [`supabase/migrations/002_event_os_schema.sql`](supabase/migrations/002_event_os_schema.sql) — Unified Event OS tables (`halls`, `sessions`, `volunteers`, `vendors`, `incidents`, `announcements`, `qa_questions`, `proposals`, `schedule_changes`).
3. [`supabase/migrations/003_auth_rls_hardening.sql`](supabase/migrations/003_auth_rls_hardening.sql) — Adds `owner_id`, `sponsors`, `policies`, `public_enabled`, `public_slug`, backfills demo records, and enforces initial public-vs-owner RLS policies.
4. [`supabase/migrations/004_universal_event_platform.sql`](supabase/migrations/004_universal_event_platform.sql) — Adds `workspaces`, `workspace_members` (RBAC), `clients`, `decoration_requirements`, and `budget_items`; extends `projects` (`workspace_id`, `account_scope`, `event_category`, `client_id`, `personal_plan`, `decoration_items`, `budget_items`, `public_config`, `introvert_mode`) and `vendors` (`quotation_amount`, `booking_status`, `payment_status`, `deliverables`); enforces workspace-isolated RLS policies keeping client, budget, vendor, and internal decoration data strictly private.

---

## 🧪 Verification & Local 5-Journey Test Plan

### Static & Build Checks
```bash
npm install
npx tsc --noEmit
npm run lint
npm run build
```

### Local Offline Server (Zero Sarvam API Calls)
Start the server in offline mock mode (PowerShell):
```powershell
$env:ECHOFRAME_MOCK_SARVAM='true'
npm run dev -- --port 3132
```
*(To test production fail-closed auth behavior locally, run `npm run build` followed by `npx next start -p 3132` without Supabase env vars and verify `/api/events` returns `401`.)*

### Manual / HTTP Verification of All 5 Journeys
1. **Journey 1 — Personal Birthday Hosting**:
   - Call `POST /api/intelligence/plan-event` with a natural-language birthday description; confirm all 10 AI planner sections return with `isSuggestedOnly: true` and `provider: 'fallback'` under `ECHOFRAME_MOCK_SARVAM=true`.
   - Save the event via `POST /api/events` (authenticated) with `accountScope: 'personal'` and `eventCategory: 'birthday'`.
   - Generate an announcement via `POST /api/intelligence/announcement` and verify `GET /api/public/events/[id]` returns the sanitized public guest portal projection.
2. **Journey 2 — Introvert Hosting ("Host Without Speaking")**:
   - Call `POST /api/intelligence/host-turn` with `introvertMode: { enabled: true, speakingFrequency: 'minimal', quietMode: true, autoRespondToGuests: true }`, `personality: 'minimal_speaking'` (and test `'traditional_indian'`), plus follow-up turns with `conversationHistory`.
   - Submit a guest question via `POST /api/public/events/[id]/qa` and confirm `201` creation in backend persistence.
3. **Journey 3 — Professional Decoration & Business Event Management**:
   - Create a client (`POST /api/events` with `kind: 'client'`) and a business event (`accountScope: 'business'`) with `decorationItems`, `vendors` (across the 18 categories), and `budgetItems`.
   - Test `POST /api/uploads/decoration` with a valid PNG (expect `200`) and invalid MIME type or forged magic bytes (expect `400`).
4. **Journey 4 — Live Operational Change & Shared State Sync**:
   - Submit an operational change via `POST /api/intelligence/command` (e.g., delayed photographer & moved cake-cutting slot).
   - Apply the approved schedule update via `PATCH /api/events/[id]`.
   - Confirm the updated timing immediately propagates to `GET /api/public/events/[id]` and `POST /api/intelligence/host-turn`.
5. **Journey 5 — Security, RBAC & Public Projection Privacy**:
   - Confirm unauthenticated `GET/POST /api/events` and `POST /api/uploads/decoration` return `401`.
   - Confirm User B receives `403` when reading or mutating User A's private event (`GET/PATCH/DELETE /api/events/[id]`).
   - Confirm `GET /api/public/events/[id]` strictly omits `budgetItems`, `clientId`, `vendors`, `volunteers`, `attendees`, `incidents`, `tasks`, decoration `internalNotes`, and speaker `email`/`phone`.
   - Confirm zero `SARVAM_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` values appear in `.next/static` or API responses.

---

## 📄 License

MIT License. Built for universal AI event hosting and multi-agent event operations.
