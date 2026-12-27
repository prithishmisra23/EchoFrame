# 🎙️ EchoFrame — Sarvam-First AI Event Operating System

> **An end-to-end, multilingual AI Event Operating System for live conferences, hackathons, and productions**  
> Stack: Next.js (App Router) · TypeScript · Zod · Sarvam AI (`saaras:v3` STT, `sarvam-105b` Intelligence, `bulbul:v4-flash` TTS) · Supabase Postgres

---

## 🌟 Overview

**EchoFrame** unifies event onboarding, autonomous AI stage hosting, live operational incident management, deterministic conflict detection, and a public attendee portal inside a single shared-state platform powered by **Sarvam AI**.

**Flagship demo**: *Think for Bharat 1.0* — a national 24-hour AI hackathon at Bharat Mandapam, New Delhi with 2,400+ attendees across 4 halls (*Kalam Grand Auditorium*, *Ramanujan Tech Arena*, *Aryabhata Hackers Bay*, and *Hall B*), complete with speakers, volunteers, vendors, live incidents, stage announcements, and moderated attendee Q&A.

---

## ⚡ Core Features & Architecture

### 1. 🎙️ Autonomous AI Event Host (`Stage & Announcements`)
- **Live Voice Loop**: Browser Microphone (`getUserMedia` + Web Audio `AnalyserNode` VU meter + ~1.2s VAD silence detection + voice barge-in) → `POST /api/sarvam/stt` (`saaras:v3` with Web Speech Recognition fallback) → `POST /api/intelligence/host-turn` (`sarvam-105b` with deterministic fallback) → `POST /api/sarvam/tts` (`bulbul:v4-flash` with `audio.setSinkId()` speaker routing & `speechSynthesis` fallback) → Venue Speaker.
- **Operator Controls**: Start/Stop Host, **Emergency Stop**, **Human Takeover Mode**, Pause/Resume, Mute Mic, Repeat Last Response, language/personality/response-length/Bulbul voice selectors, 8 Hosting Behavior Cues (with `ConfirmDialog`-gated Safety Notice), Manual Announcement Override, and an **Announcement Studio & PA Queue** (`draft → approved → played`) with WAV export.
- **Strict Grounding & Privacy**: `POST /api/intelligence/host-turn` strips private operational fields (`volunteers`, `vendors`, `attendees`, `guests`, speaker emails/phones/notes) and only reads verified public event data plus `approved`/`played` announcements—never unapproved drafts or private incidents.

### 2. 🧭 7-Step Event Onboarding + CSV/JSON Import
- Guided wizard (`EventOnboardingWizard`) covering: (1) Event Details, Sponsors & Policies, (2) Halls & Sessions with **JSON / RFC-4180 CSV file import** and downloadable sample templates, (3) Speakers with bio & confirmation status, (4) FAQs & Venue Facilities, (5) AI Stage Host language/voice configuration, (6) Live Mic VU & Dual-Tone Speaker Test, and (7) 8-point `evaluateHostLaunchChecklist` verification.

### 3. 🤖 Event Autopilot Briefing & Health Overview
- Deterministic `AutopilotBriefing` (`buildEventAutopilotBriefing`) embedded in **Overview** and **Operations → Overview** showing live/upcoming sessions, open incidents, overdue tasks, unconfirmed speakers, delayed vendors, active conflicts, pending approvals, and prioritized 1-click resolution links.
- Real-time **Event Health Score** and live activity feed.

### 4. 🌐 Public Attendee Portal (`/event/[id]`) + QR Code Sharing
- Unauthenticated, mobile-ready attendee view at `/event/[id]` synchronized via `localStorage` cross-tab sync and Supabase public read policies.
- Displays live/upcoming schedule, halls & venue facilities, speaker bios, approved/played announcements with audio playback, FAQs, sponsors, policies, **Ask Event AI** (`POST /api/intelligence/assistant`), and **Live Q&A** submission (`POST /api/intelligence/qa`).
- **QR Share Dialog** (`QrShareDialog`) generates downloadable PNG QR codes, copyable share links, and direct preview links.

### 5. 🔐 Authentication & Workspace Isolation (`/login`, `/signup`)
- Role-aware organizer authentication (`organizer`, `operations`, `stage_host`) via `/login` and `/signup`, plus 1-click **Demo Workspace** entry (`demo-organizer`).
- Workspaces scope visible projects via `ownerId` (`getVisibleProjectsForUser`) while preserving seeded demo projects.

### 6. 🛰️ Operations Control Tower, Voice Inbox & Conflict Engine
- **Voice Inbox** (`POST /api/intelligence/command`): Transcribe or type operational updates in English, Hindi, Tamil, Telugu, Kannada, Bengali, or Marathi; resolves entities with ambiguity prompts, runs deterministic conflict checks (`src/lib/conflict-engine.ts`), and stages schedule shift proposals + drafted announcements behind a human approval gate.
- **Live Operations**: Full incident lifecycle (`REPORTED → TRIAGED → ASSIGNED → IN_PROGRESS → RESOLVED → VERIFIED`), task & volunteer board with dependency tracking, vendor directory, and server-enforced approvals via `POST /api/tasks/approve` (returns `409` on duplicate execution and `422` when `dependsOn` prerequisites are incomplete).

---

## 🎯 14-Step Local Hackathon Demo Guide

Run EchoFrame locally (`npm run dev`, open `http://localhost:3000`)—no API keys are required for offline/simulated mode:

1. **Authenticate**: On `/login` (or `/signup`), create a local organizer account or click **Continue in Demo Workspace**.
2. **Create or Import Event**: Click **Create Event** (or go to **Events → Guided Onboarding / Import CSV-JSON**) and either fill the 7-step wizard or upload a `.json` / `.csv` schedule & speaker sheet.
3. **Configure AI Stage Host**: In Step 5 of onboarding (or **Stage & Announcements → Autonomous AI Host (Live)**), pick the host language (`en-IN`, `hi-IN`, `ta-IN`, etc.), personality, response length, and Bulbul voice.
4. **Test Mic & Speaker**: Run the Microphone VU check and **Speaker Test** chime to verify audio input/output device routing.
5. **Verify Launch Readiness**: Review the 8-point **Host Launch Checklist** in Step 7 (or at the top of the Stage Host console) and launch into the event.
6. **Welcome the Audience**: In **Stage & Announcements → Autonomous AI Host (Live)**, click **Start Host** and press the **Welcome** cue to deliver the opening address aloud.
7. **Ask an Attendee Question**: Speak into the mic (or type in the text fallback box), e.g., *"When is the next session in Kalam Grand Auditorium and who is speaking?"* — verify the grounded spoken reply and source badges.
8. **Voice-Report a Speaker Delay**: Open **Voice Inbox**, record or enter *"Dr. Ananya Rao is delayed by 30 minutes for her Kalam Auditorium keynote"*, and submit.
9. **Inspect Detected Conflict**: Review the deterministic conflict alert (speaker/hall overlap or delay cascade) and staged schedule shift proposal + drafted announcement.
10. **Approve Revised Schedule**: In **Operations** (or the proposal approval card), approve the staged task/proposal (`POST /api/tasks/approve`) to apply the schedule change.
11. **Verify Shared State Sync**: Confirm the revised session time, speaker status, and approved announcement now appear across **Schedule & Halls**, **Overview**, and **Stage Host → Operational Awareness**.
12. **AI Host Announces the Change**: Back in **Stage & Announcements → Autonomous AI Host (Live)**, click **Approved Schedule Update** (or 1-click announce in Operational Awareness) so the AI Host broadcasts the confirmed change.
13. **Verify Public Attendee Portal (`/event/[id]`)**: Click **Public Link & QR** in the header/sidebar, scan the QR or open `/event/<event-id>` in an incognito/second tab (no login required), and confirm the updated schedule, approved announcement, **Ask Event AI**, and **Live Q&A** reflect the change with zero private incidents exposed.
14. **Review Operations Control Tower**: Open **Operations** to view the updated **Event Health Score**, **Event Autopilot Briefing**, resolved/open incidents, and test **Human Takeover Mode** / **Emergency Stop** on the Stage Host console.

---

## 🚀 Environment & Production Deployment Checklist

### 1. Environment Variables
Create `.env.local` for local live-API development or configure these variables in your hosting provider:

```env
# Sarvam AI (STT saaras:v3, LLM sarvam-105b, TTS bulbul:v4-flash)
SARVAM_API_KEY=sk_your_sarvam_key_here

# Supabase Project (Auth + Postgres Persistence)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# Server-side Supabase write operations (recommended for API routes)
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here
```

> **Offline / Zero-Key Behavior**: Without `.env.local`, Sarvam endpoints automatically run in local deterministic/simulation mode (`provider: 'simulation'` or `'fallback'`, `isConfigured: false`) with Web Speech browser fallbacks, and persistence uses browser `localStorage`.

### 2. Local Dev Auth vs. Supabase Auth

| Mode | Condition | How It Works |
|------|-----------|--------------|
| **Local Dev Auth (`local_dev`)** | `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is **unset** | Accounts and sessions are stored locally in browser `localStorage` (`echoframe_local_users` and `echoframe_local_session` with salted SHA-256 password hashes). Workspace isolation is enforced client-side via `ownerId` / `getVisibleProjectsForUser()`. Demo Workspace (`demo-organizer`) is always available. |
| **Supabase Auth (`supabase`)** | Both `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are **set** | `/login` and `/signup` authenticate against Supabase Auth (`signInWithPassword` / `signUp` with user metadata `name` & `role`). Database reads/writes are enforced server-side by Postgres Row-Level Security (`auth.uid()`). |

### 3. Run Supabase Migrations (In Order)
Execute all three SQL migrations in the Supabase SQL Editor (or via Supabase CLI) before deploying:
1. [`supabase/migrations/001_echoframe_schema.sql`](supabase/migrations/001_echoframe_schema.sql) — Core `projects`, `agents`, `tasks`, and `activity_logs` tables.
2. [`supabase/migrations/002_event_os_schema.sql`](supabase/migrations/002_event_os_schema.sql) — Unified Event OS tables (`halls`, `sessions`, `volunteers`, `vendors`, `incidents`, `announcements`, `qa_questions`, `proposals`, `schedule_changes`).
3. [`supabase/migrations/003_auth_rls_hardening.sql`](supabase/migrations/003_auth_rls_hardening.sql) — Adds `owner_id`, `sponsors`, `policies`, `public_enabled`, `public_slug`, backfills seeded demo records, and enforces production RLS (public `/event/[id]` read for `public_enabled = true` & `approved`/`played` announcements vs. authenticated `auth.uid()` owner-only access for operational tables like `incidents`, `volunteers`, `vendors`, `proposals`, `tasks`, and `activity_logs`).

### 4. Vercel Production Deployment Steps
1. Push the repository to GitHub and import the project into **Vercel**.
2. Set Framework Preset to **Next.js** (Build Command: `npm run build`, Output Directory: `.next`).
3. Add `SARVAM_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in **Vercel → Project Settings → Environment Variables**.
4. Ensure all 3 Supabase migrations (`001`, `002`, `003`) are applied to your production Supabase database and configure your production domain in **Supabase → Authentication → URL Configuration** (`Site URL` and `Redirect URLs`).
5. Deploy over **HTTPS** (required by browsers for `navigator.mediaDevices.getUserMedia` microphone access and `HTMLAudioElement.setSinkId` output routing).
6. Smoke-test `/login`, `/signup`, `/`, `/event/proj-bharat-2026`, and the API routes post-deploy.

---

## 🛠️ Verification Commands

```bash
npm install
npx tsc --noEmit
npm run lint
npm run build
```

---

## 📄 License

MIT License. Built for multi-agent AI event operations.
