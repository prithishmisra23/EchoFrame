# EchoFrame — Architecture & Reliability Audit

> **Architecture**: Sarvam-First AI Event Operating System  
> **Stack**: Next.js (App Router) · TypeScript · Zod · Sarvam AI (`bulbul:v4-flash`, `saarika:v2.5`/`saaras:v3`, `sarvam-105b`) · Supabase Postgres

---

## 1. Executive Summary

EchoFrame has been refactored into a **Sarvam-first AI Event Operating System** with a single shared event data layer (`src/lib/types.ts`, `src/lib/store.tsx`, `src/lib/conflict-engine.ts`) and zero third-party telephony dependencies.

Key architectural pillars now implemented:
1. **Unified Event Data Layer & Deterministic Conflict Engine**: `src/lib/types.ts` and `src/lib/conflict-engine.ts` model halls, speakers, sessions, attendees, volunteers, vendors, incidents, announcements, Q&A questions, tasks, and operational proposals, computing real-time schedule/resource conflicts (`speaker_overlap`, `hall_overlap`, `duration_exceeded`, `missing_speaker`, `missing_volunteer`, `vendor_conflict`, `dependency_blocked`).
2. **Sarvam AI Speech & Intelligence Pipeline**:
   - `POST /api/sarvam/tts`: Multilingual Bulbul TTS across 11 Indian language codes (`en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`).
   - `POST /api/sarvam/stt`: Multipart audio transcription via `saaras:v3` / `saarika:v2.5`.
   - `src/lib/intelligence/*` + `/api/intelligence/*`: Zod-validated command interpretation, explicit entity ambiguity detection, conflict-aware schedule reasoning, grounded audience assistant Q&A, multilingual stage announcement generation, and Q&A categorization/deduplication.
3. **Human-in-the-Loop Governance**:
   - Operational proposals (`stageProposal` → `approveProposal` / `rejectProposal`) atomically update shared project schedules, speaker statuses, incidents, tasks, and Stage Host announcements only after explicit operator approval.
   - `POST /api/tasks/approve` enforces duplicate execution guards (`HTTP 409`) and task dependency prerequisite guards (`HTTP 422`).
4. **Strict Privacy & Honesty Boundaries**:
   - `POST /api/intelligence/assistant` strips private operational fields (`volunteers`, `vendors`, `attendees`, speaker contact info/notes) and only surfaces `approved`/`played` announcements.
   - Stage Host explicitly labels browser audio playback as ready for external PA handoff rather than claiming hardware PA control.

---

## 2. Module Status Matrix

| Domain | Primary Files / Routes | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Shared Event Store & Conflict Engine** | `src/lib/types.ts`<br/>`src/lib/store.tsx`<br/>`src/lib/conflict-engine.ts` | **LIVE** | Hydrates `localStorage` and optionally syncs to Supabase; deterministic conflict detection runs reactively on active event state. |
| **Live Event Health Dashboard** | `src/components/dashboard/EventHealthOverview.tsx`<br/>`src/components/dashboard/StatCards.tsx` | **LIVE** | Displays computed health score, live/upcoming sessions, incidents, approvals, conflicts, and volunteer/vendor/speaker breakdowns from store state. |
| **Incident, Volunteer & Vendor Ops** | `src/components/operations/LiveOperations.tsx`<br/>`src/components/operations/IncidentManager.tsx`<br/>`src/components/operations/VolunteerTaskBoard.tsx`<br/>`src/components/operations/VendorManager.tsx` | **LIVE** | Full `REPORTED → VERIFIED` incident lifecycle, voice reporting, dependency-aware task filters, and vendor delivery tracking. |
| **Voice Command & Intelligence API** | `src/components/voice-command/VoiceCommandCenter.tsx`<br/>`src/app/api/intelligence/command/route.ts`<br/>`src/app/api/sarvam/stt/route.ts` | **LIVE (with fallback)** | Uses Sarvam STT + Sarvam 105B with Zod validation; falls back deterministically when `SARVAM_API_KEY` is absent. |
| **AI Stage Host & PA Handoff** | `src/components/stage-host/StageHostExperience.tsx`<br/>`src/app/api/intelligence/announcement/route.ts`<br/>`src/app/api/sarvam/tts/route.ts` | **LIVE (with Web Speech fallback)** | Supports IEM rehearsal, VU meter, script generation, approval flow, WAV download, and PA cue copy. |
| **Audience Assistant & Live Q&A** | `src/components/attendees/AttendeePersonalAiExperience.tsx`<br/>`src/app/api/intelligence/assistant/route.ts`<br/>`src/app/api/intelligence/qa/route.ts` | **LIVE** | Grounded strictly in sanitized event DB and approved announcements; Q&A supports duplicate detection and moderator triage. |
| **Supabase Event OS Schema** | `supabase/migrations/001_echoframe_schema.sql`<br/>`supabase/migrations/002_event_os_schema.sql` | **READY** | Idempotent SQL tables with RLS policies; requires `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` to enable cloud sync. |

---

## 3. Verification Checklist

Run the following checks to verify system integrity:
1. `npx tsc --noEmit` — zero TypeScript errors across the entire repository.
2. `node scripts/reliability_audit.js` (against a running dev/prod server on `http://localhost:3000`) — verifies Sarvam TTS/STT endpoints, intelligence command & grounded assistant APIs, task approval `409`/`422` guards, and zero client-side key exposure.
