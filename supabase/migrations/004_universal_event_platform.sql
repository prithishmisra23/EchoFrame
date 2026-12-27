-- ==============================================================================
-- EchoFrame — Supabase Migration: 004_universal_event_platform.sql
-- Additive schema for Personal & Business Event Hosting Platform:
--   - workspaces & workspace_members (RBAC: owner | admin | coordinator | stage_manager | viewer)
--   - clients (Business Event Organizer CRM)
--   - decoration_requirements & budget_items
--   - projects extensions (workspace_id, account_scope, event_category, client_id,
--     personal_plan, decoration_items, budget_items, public_config)
--   - vendors financial/booking extensions
--   - strict workspace-isolated Row-Level Security (RLS) policies
-- ==============================================================================

-- 1. Workspaces Table
CREATE TABLE IF NOT EXISTS public.workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'personal' CHECK (account_type IN ('personal', 'business')),
  organization_name TEXT,
  owner_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner_id ON public.workspaces (owner_id);

-- 2. Workspace Members & RBAC Roles Table
CREATE TABLE IF NOT EXISTS public.workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'coordinator', 'stage_manager', 'viewer')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON public.workspace_members (user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_id ON public.workspace_members (workspace_id);

-- 3. Clients Table (Business Workspace CRM)
CREATE TABLE IF NOT EXISTS public.clients (
  id TEXT PRIMARY KEY,
  workspace_id TEXT REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  tags JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clients_owner_id ON public.clients (owner_id);
CREATE INDEX IF NOT EXISTS idx_clients_workspace_id ON public.clients (workspace_id);

-- 4. Additive Columns on public.projects
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS workspace_id TEXT,
  ADD COLUMN IF NOT EXISTS account_scope TEXT DEFAULT 'personal' CHECK (account_scope IN ('personal', 'business')),
  ADD COLUMN IF NOT EXISTS event_category TEXT,
  ADD COLUMN IF NOT EXISTS client_id TEXT,
  ADD COLUMN IF NOT EXISTS personal_plan JSONB,
  ADD COLUMN IF NOT EXISTS decoration_items JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS budget_items JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS public_config JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS introvert_mode JSONB;

CREATE INDEX IF NOT EXISTS idx_projects_workspace_id ON public.projects (workspace_id);
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON public.projects (client_id);
CREATE INDEX IF NOT EXISTS idx_projects_account_scope ON public.projects (account_scope);

-- 5. Decoration Requirements Table (normalized relational table)
CREATE TABLE IF NOT EXISTS public.decoration_requirements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  area_name TEXT NOT NULL,
  title TEXT NOT NULL,
  theme TEXT,
  color_palette JSONB DEFAULT '[]'::jsonb,
  items_needed JSONB DEFAULT '[]'::jsonb,
  vendor_id TEXT,
  vendor_name TEXT,
  estimated_cost NUMERIC(12, 2),
  quoted_cost NUMERIC(12, 2),
  actual_cost NUMERIC(12, 2),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('idea', 'planned', 'quoted', 'approved', 'ordered', 'setup_in_progress', 'ready')),
  reference_images JSONB DEFAULT '[]'::jsonb,
  internal_notes TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decoration_req_project_id ON public.decoration_requirements (project_id);

-- 6. Budget Items Table (normalized financial tracker)
CREATE TABLE IF NOT EXISTS public.budget_items (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'other',
  title TEXT NOT NULL,
  vendor_id TEXT,
  vendor_name TEXT,
  estimated_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quoted_amount NUMERIC(12, 2),
  actual_cost NUMERIC(12, 2),
  advance_paid NUMERIC(12, 2) DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'advance_paid', 'partial', 'paid')),
  due_date TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_items_project_id ON public.budget_items (project_id);

-- 7. Additive Columns on public.vendors
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS quotation_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS booking_status TEXT DEFAULT 'shortlisted' CHECK (booking_status IN ('shortlisted', 'quoted', 'booked', 'confirmed', 'completed', 'cancelled')),
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'advance_paid', 'partial', 'paid')),
  ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb;

-- 8. Enable Row-Level Security (RLS) on New Tables
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decoration_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_items ENABLE ROW LEVEL SECURITY;

-- 9. Strict RLS Policies: Workspaces & Members
DROP POLICY IF EXISTS "Workspaces member or owner read" ON public.workspaces;
CREATE POLICY "Workspaces member or owner read"
  ON public.workspaces
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      owner_id = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.workspace_members wm
        WHERE wm.workspace_id = id AND wm.user_id = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS "Workspaces owner write" ON public.workspaces;
CREATE POLICY "Workspaces owner write"
  ON public.workspaces
  FOR ALL
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid()::text)
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid()::text);

DROP POLICY IF EXISTS "Workspace members read" ON public.workspace_members;
CREATE POLICY "Workspace members read"
  ON public.workspace_members
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      user_id = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.workspaces w
        WHERE w.id = workspace_id AND w.owner_id = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS "Workspace members owner manage" ON public.workspace_members;
CREATE POLICY "Workspace members owner manage"
  ON public.workspace_members
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = auth.uid()::text
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = auth.uid()::text
    )
  );

-- 10. Strict RLS Policies: Clients (never exposed publicly)
DROP POLICY IF EXISTS "Clients workspace or owner access" ON public.clients;
CREATE POLICY "Clients workspace or owner access"
  ON public.clients
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND (
      owner_id = auth.uid()::text
      OR (
        workspace_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.workspace_members wm
          WHERE wm.workspace_id = clients.workspace_id
            AND wm.user_id = auth.uid()::text
            AND wm.role IN ('owner', 'admin', 'coordinator')
        )
      )
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND owner_id = auth.uid()::text
  );

-- 11. Strict RLS Policies: Decoration Requirements & Budget Items (Private Operational Financial/Vendor Data)
DROP POLICY IF EXISTS "Decoration requirements owner or workspace access" ON public.decoration_requirements;
CREATE POLICY "Decoration requirements owner or workspace access"
  ON public.decoration_requirements
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (
          p.owner_id = auth.uid()::text
          OR (
            p.workspace_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.workspace_members wm
              WHERE wm.workspace_id = p.workspace_id
                AND wm.user_id = auth.uid()::text
                AND wm.role IN ('owner', 'admin', 'coordinator')
            )
          )
        )
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (
          p.owner_id = auth.uid()::text
          OR (
            p.workspace_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.workspace_members wm
              WHERE wm.workspace_id = p.workspace_id
                AND wm.user_id = auth.uid()::text
                AND wm.role IN ('owner', 'admin', 'coordinator')
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "Budget items owner or workspace access" ON public.budget_items;
CREATE POLICY "Budget items owner or workspace access"
  ON public.budget_items
  FOR ALL
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (
          p.owner_id = auth.uid()::text
          OR (
            p.workspace_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.workspace_members wm
              WHERE wm.workspace_id = p.workspace_id
                AND wm.user_id = auth.uid()::text
                AND wm.role IN ('owner', 'admin', 'coordinator')
            )
          )
        )
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (
          p.owner_id = auth.uid()::text
          OR (
            p.workspace_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.workspace_members wm
              WHERE wm.workspace_id = p.workspace_id
                AND wm.user_id = auth.uid()::text
                AND wm.role IN ('owner', 'admin', 'coordinator')
            )
          )
        )
    )
  );
