-- ==============================================================================
-- EchoFrame — Supabase Migration: 003_auth_rls_hardening.sql
-- Adds workspace ownership, public sponsor/policy metadata, public toggle,
-- and production Row-Level Security (RLS) policies separating:
--   1. Public read access (attendee portal /event/[id] for public_enabled events)
--   2. Authenticated owner write access (organizer/operations workspace isolation)
--
-- Note on Local Development Mode:
-- When NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are omitted,
-- EchoFrame runs in Local Development Auth mode (echoframe_local_users &
-- echoframe_local_session) and enforces workspace isolation client-side via
-- ownerId / getVisibleProjectsForUser().
-- ==============================================================================

-- 1. Additive columns on public.projects (safe & idempotent)
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS owner_id TEXT,
  ADD COLUMN IF NOT EXISTS sponsors JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS policies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS public_enabled BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_slug TEXT;

CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON public.projects (owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_public_enabled ON public.projects (public_enabled);

-- Backfill seeded demo records to the shared demo workspace owner
UPDATE public.projects
SET owner_id = 'demo-workspace'
WHERE owner_id IS NULL
  AND id IN ('proj-bharat-2026', 'proj-summit-2026', 'proj-podcast-voicetech', 'proj-decentral-2026');

-- ==============================================================================
-- 2. Production RLS Policies: Projects (Public Read vs Authenticated Owner Write)
-- ==============================================================================
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "EchoFrame public projects access" ON public.projects;
DROP POLICY IF EXISTS "Public read/write projects" ON public.projects;
DROP POLICY IF EXISTS "Projects public read enabled or owner" ON public.projects;
DROP POLICY IF EXISTS "Projects owner insert" ON public.projects;
DROP POLICY IF EXISTS "Projects owner update" ON public.projects;
DROP POLICY IF EXISTS "Projects owner delete" ON public.projects;

-- Anyone (including unauthenticated attendees on /event/[id]) can read public events,
-- demo workspace events, or private events owned by the signed-in Supabase user.
CREATE POLICY "Projects public read enabled or owner"
  ON public.projects
  FOR SELECT
  USING (
    public_enabled = true
    OR owner_id = 'demo-workspace'
    OR (auth.uid() IS NOT NULL AND auth.uid()::text = owner_id)
  );

-- Only authenticated users can create events owned by their own auth.uid()
CREATE POLICY "Projects owner insert"
  ON public.projects
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid()::text = owner_id
  );

-- Only the authenticated owner can update their project
CREATE POLICY "Projects owner update"
  ON public.projects
  FOR UPDATE
  USING (auth.uid() IS NOT NULL AND auth.uid()::text = owner_id)
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid()::text = owner_id);

-- Only the authenticated owner can delete their project
CREATE POLICY "Projects owner delete"
  ON public.projects
  FOR DELETE
  USING (auth.uid() IS NOT NULL AND auth.uid()::text = owner_id);

-- ==============================================================================
-- 3. Public-Facing Child Tables (Halls, Sessions, Approved Announcements, Q&A)
-- ==============================================================================

-- Halls: public read for public_enabled projects; owner write
DROP POLICY IF EXISTS "EchoFrame public halls access" ON public.halls;
DROP POLICY IF EXISTS "Halls public read" ON public.halls;
DROP POLICY IF EXISTS "Halls owner write" ON public.halls;

CREATE POLICY "Halls public read"
  ON public.halls
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.public_enabled = true OR p.owner_id = 'demo-workspace' OR p.owner_id = auth.uid()::text)
    )
  );

CREATE POLICY "Halls owner write"
  ON public.halls
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

-- Sessions: public read for public_enabled projects; owner write
DROP POLICY IF EXISTS "EchoFrame public sessions access" ON public.sessions;
DROP POLICY IF EXISTS "Sessions public read" ON public.sessions;
DROP POLICY IF EXISTS "Sessions owner write" ON public.sessions;

CREATE POLICY "Sessions public read"
  ON public.sessions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.public_enabled = true OR p.owner_id = 'demo-workspace' OR p.owner_id = auth.uid()::text)
    )
  );

CREATE POLICY "Sessions owner write"
  ON public.sessions
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

-- Announcements: public attendees may ONLY read approved or played announcements (never unapproved drafts)
DROP POLICY IF EXISTS "EchoFrame public announcements access" ON public.announcements;
DROP POLICY IF EXISTS "Announcements public approved read" ON public.announcements;
DROP POLICY IF EXISTS "Announcements owner write" ON public.announcements;

CREATE POLICY "Announcements public approved read"
  ON public.announcements
  FOR SELECT
  USING (
    (
      status IN ('approved', 'played')
      AND EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_id AND (p.public_enabled = true OR p.owner_id = 'demo-workspace')
      )
    )
    OR (
      auth.uid() IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
    )
  );

CREATE POLICY "Announcements owner write"
  ON public.announcements
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

-- Q&A Questions: public read for approved/answered, public insert for public_enabled events, owner moderation
DROP POLICY IF EXISTS "EchoFrame public qa_questions access" ON public.qa_questions;
DROP POLICY IF EXISTS "QA public approved read" ON public.qa_questions;
DROP POLICY IF EXISTS "QA public submit" ON public.qa_questions;
DROP POLICY IF EXISTS "QA owner write" ON public.qa_questions;

CREATE POLICY "QA public approved read"
  ON public.qa_questions
  FOR SELECT
  USING (
    (
      status IN ('approved', 'answered')
      AND EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_id AND (p.public_enabled = true OR p.owner_id = 'demo-workspace')
      )
    )
    OR (
      auth.uid() IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
    )
  );

CREATE POLICY "QA public submit"
  ON public.qa_questions
  FOR INSERT
  WITH CHECK (
    status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.public_enabled = true
    )
  );

CREATE POLICY "QA owner write"
  ON public.qa_questions
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

-- ==============================================================================
-- 4. Private Operational Tables (Owner-Scoped Read & Write Only)
--    Prevents unauthenticated /event/[id] visitors from querying internal
--    incidents, volunteer phones, vendor contracts, proposals, or task logs.
-- ==============================================================================

DROP POLICY IF EXISTS "EchoFrame public volunteers access" ON public.volunteers;
CREATE POLICY "Volunteers owner only"
  ON public.volunteers
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public vendors access" ON public.vendors;
CREATE POLICY "Vendors owner only"
  ON public.vendors
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public incidents access" ON public.incidents;
CREATE POLICY "Incidents owner only"
  ON public.incidents
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public proposals access" ON public.proposals;
CREATE POLICY "Proposals owner only"
  ON public.proposals
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public schedule_changes access" ON public.schedule_changes;
CREATE POLICY "Schedule changes owner only"
  ON public.schedule_changes
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public tasks access" ON public.tasks;
DROP POLICY IF EXISTS "Public read/write tasks" ON public.tasks;
CREATE POLICY "Tasks owner only"
  ON public.tasks
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "EchoFrame public logs access" ON public.activity_logs;
DROP POLICY IF EXISTS "EchoFrame public activity_logs access" ON public.activity_logs;
DROP POLICY IF EXISTS "Public read/write activity_logs" ON public.activity_logs;
CREATE POLICY "Activity logs owner only"
  ON public.activity_logs
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.owner_id = auth.uid()::text)
  );
