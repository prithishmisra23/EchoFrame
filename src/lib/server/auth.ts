import { createClient } from '@supabase/supabase-js';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import { isDemoProject } from '@/lib/selectors';
import type { AccountType, Project, WorkspaceRole } from '@/lib/types';

export type EventPermission =
  | 'read'
  | 'write'
  | 'delete'
  | 'manage_team'
  | 'manage_budget'
  | 'stage_control'
  | 'moderate_qa';

export interface ServerAuthUser {
  id: string;
  email: string;
  name: string;
  role: WorkspaceRole;
  accountType: AccountType;
  workspaceId: string;
  organizationName?: string;
  isDemo?: boolean;
  authMode: 'supabase' | 'local_dev';
}

export interface VerifyServerAuthResult {
  authenticated: boolean;
  user: ServerAuthUser | null;
  error?: string;
  statusCode?: 401 | 503;
}

export interface AccessCheckResult {
  allowed: boolean;
  statusCode?: 401 | 403 | 404;
  error?: string;
  effectiveRole?: WorkspaceRole;
}

const VALID_WORKSPACE_ROLES: ReadonlySet<WorkspaceRole> = new Set([
  'owner',
  'admin',
  'coordinator',
  'stage_manager',
  'viewer',
]);

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<EventPermission>> = {
  owner: new Set([
    'read',
    'write',
    'delete',
    'manage_team',
    'manage_budget',
    'stage_control',
    'moderate_qa',
  ]),
  admin: new Set([
    'read',
    'write',
    'delete',
    'manage_team',
    'manage_budget',
    'stage_control',
    'moderate_qa',
  ]),
  coordinator: new Set([
    'read',
    'write',
    'manage_budget',
    'stage_control',
    'moderate_qa',
  ]),
  stage_manager: new Set(['read', 'stage_control', 'moderate_qa']),
  viewer: new Set(['read']),
};

function normalizeWorkspaceRole(value: unknown): WorkspaceRole {
  if (typeof value === 'string') {
    if (VALID_WORKSPACE_ROLES.has(value as WorkspaceRole)) {
      return value as WorkspaceRole;
    }
    if (value === 'organizer') return 'owner';
    if (value === 'operations') return 'coordinator';
    if (value === 'stage_host') return 'stage_manager';
  }
  return 'viewer';
}

function normalizeAccountType(value: unknown): AccountType {
  return value === 'business' ? 'business' : 'personal';
}

function isSupabaseConfiguredOnServer(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

function mapSupabaseUser(sbUser: SupabaseAuthUser): ServerAuthUser {
  const meta = sbUser.user_metadata || {};
  const email = sbUser.email || '';
  const name =
    typeof meta.name === 'string' && meta.name.trim()
      ? meta.name.trim()
      : email.split('@')[0] || 'Organizer';
  const role = normalizeWorkspaceRole(meta.role ?? 'owner');
  const accountType = normalizeAccountType(meta.accountType);
  const organizationName =
    typeof meta.organizationName === 'string' && meta.organizationName.trim()
      ? meta.organizationName.trim()
      : undefined;
  const workspaceId =
    typeof meta.workspaceId === 'string' && meta.workspaceId.trim()
      ? meta.workspaceId.trim()
      : `ws-${sbUser.id}`;

  return {
    id: sbUser.id,
    email,
    name,
    role,
    accountType,
    workspaceId,
    organizationName,
    isDemo: false,
    authMode: 'supabase',
  };
}

function parseDevHeader(rawHeader: string): ServerAuthUser | null {
  let jsonText = rawHeader.trim();
  if (!jsonText) return null;

  if (!jsonText.startsWith('{')) {
    try {
      const decoded = Buffer.from(jsonText, 'base64').toString('utf8');
      if (decoded.trim().startsWith('{')) {
        jsonText = decoded.trim();
      }
    } catch {
      // ignore base64 decode errors
    }
  }

  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const id = typeof parsed.id === 'string' ? parsed.id.trim() : '';
    if (!id || id.length > 128) return null;

    const email =
      typeof parsed.email === 'string' && parsed.email.trim()
        ? parsed.email.trim()
        : `${id}@echoframe.local`;
    const name =
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim()
        : email.split('@')[0] || 'Developer';
    const role = normalizeWorkspaceRole(parsed.role ?? 'owner');
    const accountType = normalizeAccountType(parsed.accountType);
    const workspaceId =
      typeof parsed.workspaceId === 'string' && parsed.workspaceId.trim()
        ? parsed.workspaceId.trim()
        : `ws-${id}`;
    const organizationName =
      typeof parsed.organizationName === 'string' && parsed.organizationName.trim()
        ? parsed.organizationName.trim()
        : undefined;

    return {
      id,
      email,
      name,
      role,
      accountType,
      workspaceId,
      organizationName,
      isDemo: Boolean(parsed.isDemo || id === 'demo-organizer'),
      authMode: 'local_dev',
    };
  } catch {
    return null;
  }
}

/**
 * Verifies the incoming request's authentication credentials on the server.
 * - With Supabase configured: validates the Authorization Bearer JWT via Supabase `auth.getUser(token)`.
 * - In production without Supabase: fails closed (never accepts dev headers or localStorage accounts).
 * - In non-production (`development` / `test`) without Supabase: accepts the dev-only `x-echoframe-dev-user` header.
 */
export async function verifyServerAuth(req: Request): Promise<VerifyServerAuthResult> {
  if (isSupabaseConfiguredOnServer()) {
    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) {
      return {
        authenticated: false,
        user: null,
        error: 'Missing Authorization Bearer token.',
        statusCode: 401,
      };
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    try {
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.auth.getUser(token);
      if (error || !data?.user) {
        return {
          authenticated: false,
          user: null,
          error: error?.message || 'Invalid or expired authentication token.',
          statusCode: 401,
        };
      }

      return {
        authenticated: true,
        user: mapSupabaseUser(data.user),
      };
    } catch {
      return {
        authenticated: false,
        user: null,
        error: 'Failed to verify authentication token with Supabase.',
        statusCode: 401,
      };
    }
  }

  // Fail closed in production when Supabase is not configured
  if (process.env.NODE_ENV === 'production') {
    return {
      authenticated: false,
      user: null,
      error: 'Production authentication requires Supabase configuration.',
      statusCode: 401,
    };
  }

  // Development / test-only header fallback when Supabase isn't configured
  const devHeader = req.headers.get('x-echoframe-dev-user');
  if (!devHeader) {
    return {
      authenticated: false,
      user: null,
      error: 'Authentication required.',
      statusCode: 401,
    };
  }

  const devUser = parseDevHeader(devHeader);
  if (!devUser) {
    return {
      authenticated: false,
      user: null,
      error: 'Invalid x-echoframe-dev-user authentication header.',
      statusCode: 401,
    };
  }

  return {
    authenticated: true,
    user: devUser,
  };
}

/**
 * Enforces event ownership / workspace isolation and RBAC permissions (`owner | admin | coordinator | stage_manager | viewer`).
 */
export function requireEventAccess(
  authUser: ServerAuthUser | null | undefined,
  project: Project | null | undefined,
  requiredPermission: EventPermission
): AccessCheckResult {
  if (!authUser) {
    return {
      allowed: false,
      statusCode: 401,
      error: 'Authentication required.',
    };
  }

  if (!project) {
    return {
      allowed: false,
      statusCode: 404,
      error: 'Event not found.',
    };
  }

  const isDemo = isDemoProject(project) || project.ownerId === 'demo-workspace';
  const isOwner = Boolean(project.ownerId && project.ownerId === authUser.id);
  const isWorkspaceMember = Boolean(
    project.workspaceId &&
      authUser.workspaceId &&
      project.workspaceId === authUser.workspaceId
  );

  if (!isDemo && !isOwner && !isWorkspaceMember) {
    return {
      allowed: false,
      statusCode: 403,
      error: 'Forbidden: you do not have access to this event.',
    };
  }

  // The explicit owner (or demo user on demo projects) holds owner permissions
  const effectiveRole: WorkspaceRole = isOwner
    ? 'owner'
    : isDemo && authUser.isDemo
      ? 'owner'
      : authUser.role;

  // Prevent non-demo users from deleting seeded demo events
  if (isDemo && requiredPermission === 'delete' && !isOwner) {
    return {
      allowed: false,
      statusCode: 403,
      error: 'Forbidden: seeded demo events cannot be deleted by non-owners.',
      effectiveRole,
    };
  }

  const allowedSet = ROLE_PERMISSIONS[effectiveRole] || ROLE_PERMISSIONS.viewer;
  if (!allowedSet.has(requiredPermission)) {
    return {
      allowed: false,
      statusCode: 403,
      error: `Forbidden: role "${effectiveRole}" lacks "${requiredPermission}" permission.`,
      effectiveRole,
    };
  }

  return {
    allowed: true,
    effectiveRole,
  };
}
