-- ==============================================================================
-- EchoFrame — Supabase Migration: 002_event_os_schema.sql
-- Unified Event OS Tables: Halls, Sessions, Volunteers, Vendors, Incidents,
-- Announcements, Q&A Questions, Operational Proposals, Schedule Changes, Activity Logs
-- ==============================================================================

-- 1. Halls & Venue Zones
CREATE TABLE IF NOT EXISTS public.halls (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  capacity INT NOT NULL DEFAULT 100,
  zone TEXT,
  av_equipment JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational', 'issue', 'maintenance', 'standby')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Sessions (Master Run-of-Show / Agenda)
CREATE TABLE IF NOT EXISTS public.sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  hall_id TEXT REFERENCES public.halls(id) ON DELETE SET NULL,
  day TEXT DEFAULT 'Day 1',
  start_time TEXT NOT NULL,
  end_time TEXT,
  title TEXT NOT NULL,
  description TEXT,
  speaker TEXT NOT NULL,
  speaker_id TEXT,
  stage TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed', 'delayed', 'cancelled')),
  duration_minutes INT NOT NULL DEFAULT 30,
  track TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Volunteers & Operations Staff
CREATE TABLE IF NOT EXISTS public.volunteers (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  team TEXT NOT NULL,
  assigned_hall TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  availability TEXT NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'busy', 'off_duty')),
  current_task_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Vendors & Logistics Partners
CREATE TABLE IF NOT EXISTS public.vendors (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  service_category TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  assigned_location TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'scheduled' CHECK (delivery_status IN ('scheduled', 'in_transit', 'delivered', 'delayed', 'issue')),
  outstanding_requirements JSONB DEFAULT '[]'::jsonb,
  linked_incident_ids TEXT[] DEFAULT '{}',
  operational_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Incidents (Voice/Text Operational Issue Lifecycle)
CREATE TABLE IF NOT EXISTS public.incidents (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  project_title TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('av_tech', 'speaker', 'venue', 'vendor', 'crowd_safety', 'schedule', 'other')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  location TEXT NOT NULL,
  hall_id TEXT,
  related_session_id TEXT,
  related_session_title TEXT,
  responsible_person_id TEXT,
  responsible_person_name TEXT,
  deadline TEXT,
  status TEXT NOT NULL DEFAULT 'REPORTED' CHECK (status IN ('REPORTED', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED')),
  evidence JSONB DEFAULT '[]'::jsonb,
  resolution_notes TEXT,
  source_transcript TEXT,
  history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Stage Host Announcements (Multilingual Sarvam AI Broadcasts)
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  hall_id TEXT,
  hall_name TEXT,
  session_id TEXT,
  session_title TEXT,
  type TEXT NOT NULL CHECK (type IN ('speaker_intro', 'session_intro', 'session_closing', 'speaker_transition', 'break', 'schedule_change', 'venue_change', 'custom')),
  language TEXT NOT NULL DEFAULT 'en-IN' CHECK (language IN ('en-IN', 'hi-IN', 'ta-IN', 'te-IN', 'kn-IN', 'bn-IN', 'mr-IN')),
  voice_id TEXT NOT NULL,
  script TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'played')),
  approved_at TEXT,
  played_at TEXT,
  source_proposal_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Attendee Q&A Moderation Queue
CREATE TABLE IF NOT EXISTS public.qa_questions (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  session_id TEXT,
  session_title TEXT,
  attendee_name TEXT NOT NULL,
  question_text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  duplicate_group_id TEXT,
  similar_count INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'answered')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'pinned')),
  moderator_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Operational Proposals (Human-in-the-Loop Command Center Staging)
CREATE TABLE IF NOT EXISTS public.proposals (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  source_instruction TEXT NOT NULL,
  source_transcript TEXT,
  extracted_intent JSONB DEFAULT '{}'::jsonb,
  entity_resolution JSONB DEFAULT '{}'::jsonb,
  detected_conflicts JSONB DEFAULT '[]'::jsonb,
  proposed_schedule_updates JSONB DEFAULT '[]'::jsonb,
  proposed_speaker_update JSONB,
  proposed_incident JSONB,
  proposed_tasks JSONB DEFAULT '[]'::jsonb,
  proposed_announcement JSONB,
  requires_approval BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  resolved_at TIMESTAMPTZ,
  related_incident_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Schedule Changes (Audit Trail of Approved Run-of-Show Mutations)
CREATE TABLE IF NOT EXISTS public.schedule_changes (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  proposal_id TEXT REFERENCES public.proposals(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  session_title TEXT NOT NULL,
  hall TEXT NOT NULL,
  old_time TEXT NOT NULL,
  new_time TEXT NOT NULL,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  new_speaker TEXT,
  reason TEXT NOT NULL,
  approved_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Activity Logs (Ensure exists if 002 runs standalone)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  agent_id TEXT,
  agent_name TEXT NOT NULL,
  agent_role TEXT NOT NULL,
  domain TEXT NOT NULL,
  project_id TEXT,
  project_title TEXT,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS) on all Event OS tables
ALTER TABLE public.halls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Public/Demo RLS Policies (replace with auth-scoped policies for multi-tenant production)
DROP POLICY IF EXISTS "EchoFrame public halls access" ON public.halls;
CREATE POLICY "EchoFrame public halls access" ON public.halls FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public sessions access" ON public.sessions;
CREATE POLICY "EchoFrame public sessions access" ON public.sessions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public volunteers access" ON public.volunteers;
CREATE POLICY "EchoFrame public volunteers access" ON public.volunteers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public vendors access" ON public.vendors;
CREATE POLICY "EchoFrame public vendors access" ON public.vendors FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public incidents access" ON public.incidents;
CREATE POLICY "EchoFrame public incidents access" ON public.incidents FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public announcements access" ON public.announcements;
CREATE POLICY "EchoFrame public announcements access" ON public.announcements FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public qa_questions access" ON public.qa_questions;
CREATE POLICY "EchoFrame public qa_questions access" ON public.qa_questions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public proposals access" ON public.proposals;
CREATE POLICY "EchoFrame public proposals access" ON public.proposals FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public schedule_changes access" ON public.schedule_changes;
CREATE POLICY "EchoFrame public schedule_changes access" ON public.schedule_changes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "EchoFrame public activity_logs access" ON public.activity_logs;
CREATE POLICY "EchoFrame public activity_logs access" ON public.activity_logs FOR ALL USING (true) WITH CHECK (true);
