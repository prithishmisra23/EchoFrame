# 🎙️ EchoFrame — Sarvam-First AI Event Operating System

> **An end-to-end, multilingual AI Event Operating System for live conferences, hackathons, and productions**  
> Stack: Next.js (App Router) · TypeScript · Zod · Sarvam AI (Bulbul TTS, Saarika STT, Sarvam 105B) · Supabase Postgres

---

## 🌟 Overview

**EchoFrame** unifies event planning, live operational incident management, conflict detection, AI stage hosting, and grounded attendee assistance inside a single shared-data platform powered by **Sarvam AI**.

**Flagship demo**: *Think for Bharat 1.0* — a national 24-hour AI hackathon at Bharat Mandapam, New Delhi with 2,400+ attendees across 4 halls (*Kalam Grand Auditorium*, *Ramanujan Tech Arena*, *Aryabhata Hackers Bay*, and *Hall B*), complete with speakers, volunteers, vendors, live incidents, stage announcements, and attendee Q&A.

---

## ⚡ Core Architecture & Modules

### 1. 📊 Live Event Health Dashboard
- Real-time **Overall Event Health Score** computed from open critical incidents, detected schedule/resource conflicts, overdue tasks, speaker availability, and vendor delivery status
- Live & upcoming sessions across halls
- Operational incident breakdown by severity & lifecycle status
- Pending approvals (operational tasks + intelligence proposals) and overdue tasks
- Volunteer availability (`available` / `busy` / `off_duty`), Vendor delivery status, and Speaker readiness breakdowns
- Critical alerts & detected conflicts with direct links to resolve in **Voice Command** or **Operations**

### 2. 🤖 Event Operator (Conversational Planner)
- Describe an event in English, Hindi, or Tamil via text or speech
- Extracts structured event briefs, assigns specialized AI agents, and launches live operations with a direct shortcut to **Live Event Command**

### 3. 🛰️ Live Operations, Incidents, Volunteers & Vendors
- **Full Incident Lifecycle**: `REPORTED → TRIAGED → ASSIGNED → IN_PROGRESS → RESOLVED → VERIFIED` with severity, hall/session linkage, evidence, comments, resolution notes, and audit history
- **Voice-Based Incident Reporting & Intelligence Proposals**: Record audio via microphone (`POST /api/sarvam/stt`) or enter natural-language updates (`POST /api/intelligence/command`) to stage human-approved operational proposals
- **Task & Volunteer Board**: Role/team/hall/priority/status filters, task dependencies (`dependsOn`), volunteer availability tracking, and completion verification
- **Vendor Directory**: Track service category, delivery status, outstanding requirements, linked incidents, and operational notes
- **Human-in-the-Loop Approvals**: Server-enforced duplicate execution guard (`409`) and dependency prerequisite guard (`422`) via `POST /api/tasks/approve`

### 4. ⚡ Voice Command & Shared Event Intelligence Engine
- **Sarvam STT** (`POST /api/sarvam/stt`) with `saaras:v3` / `saarika:v2.5` across `en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`, plus Web Speech fallback
- **Zod-Validated Intelligence** (`POST /api/intelligence/command`):
  - Entity resolution with explicit ambiguity detection (prompts the operator to pick matching entities instead of guessing)
  - Deterministic conflict detection (`src/lib/conflict-engine.ts`) for speaker overlaps, hall overlaps, duration overruns, missing speakers/volunteers, vendor issues, and blocked dependencies
  - Automated schedule shift proposals and drafted multilingual Stage Host announcements behind an explicit approval gate

### 5. 🎭 AI Stage Host — Live PA & Announcements
- Multilingual announcement script generation (`POST /api/intelligence/announcement`)
- **Sarvam AI Bulbul TTS** (`POST /api/sarvam/tts`) with Web Speech fallback, In-Ear Monitor (IEM) rehearsal, microphone VU meter, and WAV export / PA cue copy for external PA systems
- Shared announcement workflow (`draft → approved → played`) synced with the event database

### 6. 🧑‍💻 Grounded Audience Assistant & Live Q&A
- **Grounded Q&A** (`POST /api/intelligence/assistant`): Answers attendee questions strictly from the active event database and approved/played announcements; refuses to fabricate missing info and never exposes private incident/vendor/volunteer notes
- **Live Q&A Moderation** (`POST /api/intelligence/qa`): Categorizes audience questions, detects semantic duplicates, and supports moderator approval, rejection, pinning, and answered state
- **Attendee Directory & Roster**: Search, filter by role, toggle check-in status, register attendees, and play Sarvam TTS briefings

### 7. 🤖 Agent Studio & Project Management
- Configure 11 specialized event & podcast agents with Sarvam AI / Browser Web Speech voice profiles, autonomy modes, tool approval gates, and RAG knowledge docs
- Manage speaker status (`confirmed | pending | delayed | unavailable | declined`), session status & hall assignments, live project conflicts, and the **Speaker & Attendee Briefing Dispatcher**

### 8. 🗄️ Supabase Postgres Persistence
- Relational schema in `supabase/migrations/001_echoframe_schema.sql` and `supabase/migrations/002_event_os_schema.sql` covering `projects`, `agents`, `tasks`, `halls`, `sessions`, `volunteers`, `vendors`, `incidents`, `announcements`, `qa_questions`, `proposals`, `schedule_changes`, and `activity_logs` with Row Level Security (RLS)
- Export SQL schema directly from **Integrations Settings** (`⚙️`)

---

## 🛠️ Technology Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js (App Router) |
| Language | TypeScript + Zod |
| Styling | CSS Variables, Tailwind CSS, Dark Mode |
| Icons | Lucide React |
| Voice TTS | Sarvam AI Bulbul (`bulbul:v4-flash`) + Web Speech Fallback |
| Voice STT | Sarvam AI Saarika / Saaras (`saarika:v2.5` / `saaras:v3`) + Web Speech Fallback |
| Event Intelligence LLM | Sarvam 105B (`sarvam-105b`) + Deterministic Fallback |
| Audio I/O | Web Audio API (VU meter, IEM rehearsal, MediaRecorder) |
| Database | Supabase PostgreSQL (RLS) + localStorage offline hydration |

---

## 🚀 Getting Started

### 1. Clone & Install
```bash
git clone https://github.com/prithishmisra23/EchoFrame.git
cd EchoFrame
npm install
```

### 2. Configure Environment Variables
Create a `.env.local` file:
```env
# Sarvam AI (TTS, STT, and 105B Event Intelligence)
SARVAM_API_KEY=sk_your_key_here

# Optional Supabase Cloud Persistence
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
```

> **No API keys?** EchoFrame runs out of the box with deterministic intelligence fallbacks, Browser Web Speech TTS/STT fallbacks, and localStorage persistence.

### 3. Run Locally & Verify
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

To run the reliability audit against a running local server:
```bash
node scripts/reliability_audit.js
```

---

## 📄 License

MIT License. Built for multi-agent AI event operations.
