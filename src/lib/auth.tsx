'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import { DEFAULT_SUPABASE_SETTINGS, getSupabaseClient } from './supabase-client';
import type { AccountType, WorkspaceInfo, WorkspaceRole } from './types';

export type UserRole = 'organizer' | 'operations' | 'stage_host';

export type AuthMode = 'supabase' | 'local_dev' | 'supabase_required';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: WorkspaceRole;
  accountType: AccountType;
  organizationName?: string;
  workspaceId: string;
  workspaces: WorkspaceInfo[];
  isDemo?: boolean;
  authMode: AuthMode;
}

export interface AuthActionResult {
  success: boolean;
  user?: AuthUser;
  error?: string;
  message?: string;
  requiresEmailConfirmation?: boolean;
}

export interface SignUpParams {
  name: string;
  email: string;
  password: string;
  role?: UserRole | WorkspaceRole;
  accountType?: AccountType;
  organizationName?: string;
}

interface LocalStoredUser {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  accountType: AccountType;
  organizationName?: string;
  workspaceId: string;
  workspaces: WorkspaceInfo[];
  passwordHash: string;
  createdAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authMode: AuthMode;
  isSupabaseConfigured: boolean;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (params: SignUpParams) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  continueAsDemo: () => AuthUser;
  upgradeToBusinessWorkspace: (organizationName: string) => Promise<AuthActionResult>;
  switchWorkspace: (workspaceId: string) => void;
}

export const LOCAL_USERS_STORAGE_KEY = 'echoframe_local_users';
export const LOCAL_SESSION_STORAGE_KEY = 'echoframe_local_session';
export const DEMO_ORGANIZER_ID = 'demo-organizer';
export const DEMO_WORKSPACE_ID = 'demo-workspace';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_WORKSPACE_ROLES: ReadonlySet<WorkspaceRole> = new Set([
  'owner',
  'admin',
  'coordinator',
  'stage_manager',
  'viewer',
]);

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

let cachedSupabaseAccessToken: string | null = null;
let cachedAuthUser: AuthUser | null = null;

function mapToWorkspaceRole(value: unknown): WorkspaceRole {
  if (typeof value === 'string') {
    if (VALID_WORKSPACE_ROLES.has(value as WorkspaceRole)) {
      return value as WorkspaceRole;
    }
    if (value === 'organizer') return 'owner';
    if (value === 'operations') return 'coordinator';
    if (value === 'stage_host') return 'stage_manager';
  }
  return 'owner';
}

function normalizeAccountType(value: unknown): AccountType {
  return value === 'business' ? 'business' : 'personal';
}

function isSupabaseEnvConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function isProductionWithoutSupabase(): boolean {
  return process.env.NODE_ENV === 'production' && !isSupabaseEnvConfigured();
}

function buildDefaultWorkspaces(params: {
  userId: string;
  name: string;
  accountType: AccountType;
  role: WorkspaceRole;
  organizationName?: string;
  workspaceId?: string;
}): { workspaceId: string; workspaces: WorkspaceInfo[] } {
  const personalWsId = `ws-${params.userId}`;
  const personalWs: WorkspaceInfo = {
    id: personalWsId,
    name: `${params.name.split(' ')[0] || 'Personal'} Events`,
    accountType: 'personal',
    role: 'owner',
    ownerId: params.userId,
  };

  if (params.accountType === 'business') {
    const bizWsId = params.workspaceId && params.workspaceId !== personalWsId
      ? params.workspaceId
      : `ws-biz-${params.userId}`;
    const bizWs: WorkspaceInfo = {
      id: bizWsId,
      name: params.organizationName?.trim() || `${params.name}'s Agency`,
      accountType: 'business',
      role: params.role,
      ownerId: params.userId,
      organizationName: params.organizationName?.trim() || undefined,
    };
    return {
      workspaceId: bizWsId,
      workspaces: [bizWs, personalWs],
    };
  }

  return {
    workspaceId: params.workspaceId || personalWsId,
    workspaces: [personalWs],
  };
}

function toAsciiJsonHeader(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  let out = '';
  for (let i = 0; i < json.length; i++) {
    const code = json.charCodeAt(i);
    if (code > 127) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += json[i];
    }
  }
  return out;
}

function readSupabaseTokenFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as { access_token?: string };
        if (typeof parsed?.access_token === 'string' && parsed.access_token.trim()) {
          return parsed.access_token;
        }
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return null;
}

export function getAuthHeaders(): Record<string, string> {
  if (isSupabaseEnvConfigured()) {
    const token = cachedSupabaseAccessToken || readSupabaseTokenFromStorage();
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
    return {};
  }

  if (process.env.NODE_ENV === 'production') {
    return {};
  }

  const sessionUser = cachedAuthUser || readStoredSession();
  if (!sessionUser) {
    return {};
  }

  return {
    'x-echoframe-dev-user': toAsciiJsonHeader({
      id: sessionUser.id,
      email: sessionUser.email,
      name: sessionUser.name,
      role: sessionUser.role,
      accountType: sessionUser.accountType,
      organizationName: sessionUser.organizationName,
      workspaceId: sessionUser.workspaceId,
      isDemo: Boolean(sessionUser.isDemo),
    }),
  };
}

async function hashPassword(password: string): Promise<string> {
  const salted = `echoframe_v1::${password}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(salted);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall back to deterministic non-WebCrypto digest below
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < salted.length; i++) {
    const code = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return `fb_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function readLocalUsers(): LocalStoredUser[] {
  if (typeof window === 'undefined' || isProductionWithoutSupabase()) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalUsers(users: LocalStoredUser[]) {
  if (typeof window === 'undefined' || isProductionWithoutSupabase()) return;
  try {
    window.localStorage.setItem(LOCAL_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore restricted storage errors
  }
}

function readStoredSession(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  if (isProductionWithoutSupabase()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    const name = parsed.name || parsed.email.split('@')[0] || 'Organizer';
    const role = mapToWorkspaceRole(parsed.role);
    const accountType = normalizeAccountType(parsed.accountType);
    const defaults = buildDefaultWorkspaces({
      userId: parsed.id,
      name,
      accountType,
      role,
      organizationName: parsed.organizationName,
      workspaceId: parsed.workspaceId,
    });
    const workspaces =
      Array.isArray(parsed.workspaces) && parsed.workspaces.length > 0
        ? parsed.workspaces
        : defaults.workspaces;

    return {
      id: parsed.id,
      email: parsed.email,
      name,
      role,
      accountType,
      organizationName: parsed.organizationName,
      workspaceId: parsed.workspaceId || defaults.workspaceId,
      workspaces,
      isDemo: Boolean(parsed.isDemo || parsed.id === DEMO_ORGANIZER_ID),
      authMode: parsed.authMode === 'supabase' ? 'supabase' : 'local_dev',
    };
  } catch {
    return null;
  }
}

function writeStoredSession(sessionUser: AuthUser | null) {
  cachedAuthUser = sessionUser;
  if (typeof window === 'undefined') return;
  try {
    if (!sessionUser || isProductionWithoutSupabase()) {
      window.localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(sessionUser));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

function mapSupabaseUser(sbUser: SupabaseAuthUser): AuthUser {
  const meta = sbUser.user_metadata || {};
  const email = sbUser.email || '';
  const name =
    typeof meta.name === 'string' && meta.name.trim()
      ? meta.name.trim()
      : email.split('@')[0] || 'Organizer';
  const role = mapToWorkspaceRole(meta.role);
  const accountType = normalizeAccountType(meta.accountType);
  const organizationName =
    typeof meta.organizationName === 'string' && meta.organizationName.trim()
      ? meta.organizationName.trim()
      : undefined;
  const defaults = buildDefaultWorkspaces({
    userId: sbUser.id,
    name,
    accountType,
    role,
    organizationName,
    workspaceId: typeof meta.workspaceId === 'string' ? meta.workspaceId : undefined,
  });
  const workspaces =
    Array.isArray(meta.workspaces) && meta.workspaces.length > 0
      ? (meta.workspaces as WorkspaceInfo[])
      : defaults.workspaces;

  return {
    id: sbUser.id,
    email,
    name,
    role,
    accountType,
    organizationName,
    workspaceId: typeof meta.workspaceId === 'string' ? meta.workspaceId : defaults.workspaceId,
    workspaces,
    isDemo: false,
    authMode: 'supabase',
  };
}

export function createDemoOrganizerUser(authMode: AuthMode): AuthUser {
  return {
    id: DEMO_ORGANIZER_ID,
    email: 'demo@echoframe.local',
    name: 'Demo Organizer',
    role: 'owner',
    accountType: 'business',
    organizationName: 'EchoFrame Demo Studio',
    workspaceId: DEMO_WORKSPACE_ID,
    workspaces: [
      {
        id: DEMO_WORKSPACE_ID,
        name: 'EchoFrame Demo Studio',
        accountType: 'business',
        role: 'owner',
        ownerId: DEMO_ORGANIZER_ID,
        organizationName: 'EchoFrame Demo Studio',
      },
      {
        id: 'ws-demo-personal',
        name: 'Demo Personal Events',
        accountType: 'personal',
        role: 'owner',
        ownerId: DEMO_ORGANIZER_ID,
      },
    ],
    isDemo: true,
    authMode,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isSupabaseConfigured = isSupabaseEnvConfigured();
  const authMode: AuthMode = isSupabaseConfigured
    ? 'supabase'
    : process.env.NODE_ENV === 'production'
    ? 'supabase_required'
    : 'local_dev';

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    let unsubscribeSupabase: (() => void) | undefined;

    async function hydrateAuth() {
      if (authMode === 'supabase_required') {
        cachedSupabaseAccessToken = null;
        cachedAuthUser = null;
        if (active) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      const localSession = readStoredSession();

      if (authMode === 'supabase') {
        const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
        if (client) {
          try {
            const { data } = await client.auth.getSession();
            if (!active) return;
            if (data.session?.user) {
              cachedSupabaseAccessToken = data.session.access_token || null;
              const mapped = mapSupabaseUser(data.session.user);
              cachedAuthUser = mapped;
              setUser(mapped);
            } else if (localSession?.id === DEMO_ORGANIZER_ID) {
              cachedSupabaseAccessToken = null;
              cachedAuthUser = localSession;
              setUser(localSession);
            } else {
              cachedSupabaseAccessToken = null;
              cachedAuthUser = null;
              setUser(null);
            }

            const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
              if (!active) return;
              if (session?.user) {
                cachedSupabaseAccessToken = session.access_token || null;
                const mapped = mapSupabaseUser(session.user);
                writeStoredSession(null);
                cachedAuthUser = mapped;
                setUser(mapped);
              } else {
                cachedSupabaseAccessToken = null;
                const fallbackDemo = readStoredSession();
                const next = fallbackDemo?.id === DEMO_ORGANIZER_ID ? fallbackDemo : null;
                cachedAuthUser = next;
                setUser(next);
              }
            });
            unsubscribeSupabase = () => listener.subscription.unsubscribe();
          } catch {
            if (active) {
              const next = localSession?.id === DEMO_ORGANIZER_ID ? localSession : null;
              cachedAuthUser = next;
              setUser(next);
            }
          } finally {
            if (active) setIsLoading(false);
          }
          return;
        }
      }

      if (active) {
        cachedAuthUser = localSession;
        setUser(localSession);
        setIsLoading(false);
      }
    }

    void hydrateAuth();

    const handleStorage = (event: StorageEvent) => {
      if (authMode === 'supabase_required') return;
      if (event.key === LOCAL_SESSION_STORAGE_KEY || event.key === null) {
        const updated = readStoredSession();
        setUser((prev) => {
          if (authMode === 'supabase' && prev && !prev.isDemo && !updated) {
            return prev;
          }
          cachedAuthUser = updated;
          return updated;
        });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorage);
    }

    return () => {
      active = false;
      unsubscribeSupabase?.();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorage);
      }
    };
  }, [authMode]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (authMode === 'supabase_required') {
        return {
          success: false,
          error:
            'Production authentication requires Supabase configuration (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).',
        };
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
        return { success: false, error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters.' };
      }

      if (authMode === 'supabase') {
        const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
        if (!client) {
          return { success: false, error: 'Supabase client is unavailable.' };
        }
        const { data, error } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) {
          return { success: false, error: error.message };
        }
        if (!data.user) {
          return { success: false, error: 'Authentication succeeded without a user record.' };
        }
        cachedSupabaseAccessToken = data.session?.access_token || null;
        const mapped = mapSupabaseUser(data.user);
        writeStoredSession(null);
        cachedAuthUser = mapped;
        setUser(mapped);
        return { success: true, user: mapped, message: 'Signed in via Supabase Auth.' };
      }

      // Local Development Auth mode (non-production only)
      const users = readLocalUsers();
      const matched = users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!matched) {
        return {
          success: false,
          error: 'No local account found for this email. Sign up first or continue in Demo Workspace.',
        };
      }
      const hashed = await hashPassword(password);
      if (matched.passwordHash !== hashed) {
        return { success: false, error: 'Invalid email or password.' };
      }

      const role = mapToWorkspaceRole(matched.role);
      const accountType = normalizeAccountType(matched.accountType);
      const defaults = buildDefaultWorkspaces({
        userId: matched.id,
        name: matched.name,
        accountType,
        role,
        organizationName: matched.organizationName,
        workspaceId: matched.workspaceId,
      });

      const authUser: AuthUser = {
        id: matched.id,
        email: matched.email,
        name: matched.name,
        role,
        accountType,
        organizationName: matched.organizationName,
        workspaceId: matched.workspaceId || defaults.workspaceId,
        workspaces:
          Array.isArray(matched.workspaces) && matched.workspaces.length > 0
            ? matched.workspaces
            : defaults.workspaces,
        isDemo: false,
        authMode: 'local_dev',
      };
      writeStoredSession(authUser);
      setUser(authUser);
      return { success: true, user: authUser, message: 'Signed in (Local Dev Auth).' };
    },
    [authMode]
  );

  const signUp = useCallback(
    async ({
      name,
      email,
      password,
      role,
      accountType,
      organizationName,
    }: SignUpParams): Promise<AuthActionResult> => {
      if (authMode === 'supabase_required') {
        return {
          success: false,
          error:
            'Production authentication requires Supabase configuration (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).',
        };
      }

      const trimmedName = name.trim();
      const normalizedEmail = email.trim().toLowerCase();
      const safeRole: WorkspaceRole = mapToWorkspaceRole(role);
      const safeAccountType: AccountType = normalizeAccountType(accountType);
      const trimmedOrg = organizationName?.trim() || undefined;

      if (trimmedName.length < 2) {
        return { success: false, error: 'Please enter your full name (at least 2 characters).' };
      }
      if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
        return { success: false, error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters.' };
      }

      if (authMode === 'supabase') {
        const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
        if (!client) {
          return { success: false, error: 'Supabase client is unavailable.' };
        }
        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              name: trimmedName,
              role: safeRole,
              accountType: safeAccountType,
              organizationName: trimmedOrg,
            },
          },
        });
        if (error) {
          return { success: false, error: error.message };
        }
        if (data.user && data.session) {
          cachedSupabaseAccessToken = data.session.access_token || null;
          const mapped = mapSupabaseUser(data.user);
          writeStoredSession(null);
          cachedAuthUser = mapped;
          setUser(mapped);
          return { success: true, user: mapped, message: 'Account created and signed in.' };
        }
        return {
          success: true,
          requiresEmailConfirmation: true,
          message: 'Account created! Please check your email to confirm before signing in.',
        };
      }

      // Local Development Auth mode (non-production only)
      const users = readLocalUsers();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return { success: false, error: 'An account with this email already exists.' };
      }

      const passwordHash = await hashPassword(password);
      const newUserId = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const defaults = buildDefaultWorkspaces({
        userId: newUserId,
        name: trimmedName,
        accountType: safeAccountType,
        role: safeRole,
        organizationName: trimmedOrg,
      });

      const newLocalUser: LocalStoredUser = {
        id: newUserId,
        name: trimmedName,
        email: normalizedEmail,
        role: safeRole,
        accountType: safeAccountType,
        organizationName: trimmedOrg,
        workspaceId: defaults.workspaceId,
        workspaces: defaults.workspaces,
        passwordHash,
        createdAt: new Date().toISOString(),
      };

      writeLocalUsers([newLocalUser, ...users]);

      const authUser: AuthUser = {
        id: newLocalUser.id,
        email: newLocalUser.email,
        name: newLocalUser.name,
        role: newLocalUser.role,
        accountType: newLocalUser.accountType,
        organizationName: newLocalUser.organizationName,
        workspaceId: newLocalUser.workspaceId,
        workspaces: newLocalUser.workspaces,
        isDemo: false,
        authMode: 'local_dev',
      };
      writeStoredSession(authUser);
      setUser(authUser);
      return { success: true, user: authUser, message: 'Local account created and signed in.' };
    },
    [authMode]
  );

  const upgradeToBusinessWorkspace = useCallback(
    async (organizationName: string): Promise<AuthActionResult> => {
      if (!user) {
        return { success: false, error: 'Sign in required before upgrading workspace.' };
      }
      const trimmedOrg = organizationName.trim();
      if (trimmedOrg.length < 2) {
        return {
          success: false,
          error: 'Please enter an organization or agency name (at least 2 characters).',
        };
      }

      const existingBiz = user.workspaces.find((ws) => ws.accountType === 'business');
      const bizWsId = existingBiz?.id || `ws-biz-${user.id}`;
      const businessWorkspace: WorkspaceInfo = {
        id: bizWsId,
        name: trimmedOrg,
        accountType: 'business',
        role: 'owner',
        ownerId: user.id,
        organizationName: trimmedOrg,
        createdAt: existingBiz?.createdAt || new Date().toISOString(),
      };

      const nextWorkspaces = [
        businessWorkspace,
        ...user.workspaces.filter((ws) => ws.id !== bizWsId),
      ];

      const updatedUser: AuthUser = {
        ...user,
        accountType: 'business',
        organizationName: trimmedOrg,
        workspaceId: bizWsId,
        role: 'owner',
        workspaces: nextWorkspaces,
      };

      if (authMode === 'supabase' && !user.isDemo) {
        const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
        if (client) {
          const { error } = await client.auth.updateUser({
            data: {
              accountType: 'business',
              organizationName: trimmedOrg,
              workspaceId: bizWsId,
              workspaces: nextWorkspaces,
              role: 'owner',
            },
          });
          if (error) {
            return { success: false, error: error.message };
          }
        }
      } else if (authMode === 'local_dev' && !user.isDemo) {
        const users = readLocalUsers();
        const updatedLocalUsers = users.map((u) =>
          u.id === user.id
            ? {
                ...u,
                accountType: 'business' as const,
                organizationName: trimmedOrg,
                workspaceId: bizWsId,
                workspaces: nextWorkspaces,
                role: 'owner' as const,
              }
            : u
        );
        writeLocalUsers(updatedLocalUsers);
      }

      if (user.authMode === 'local_dev' || user.isDemo) {
        writeStoredSession(updatedUser);
      } else {
        cachedAuthUser = updatedUser;
      }
      setUser(updatedUser);
      return {
        success: true,
        user: updatedUser,
        message: `Upgraded to Business Workspace "${trimmedOrg}".`,
      };
    },
    [user, authMode]
  );

  const switchWorkspace = useCallback(
    (workspaceId: string) => {
      if (!user) return;
      const target = user.workspaces.find((ws) => ws.id === workspaceId);
      if (!target) return;

      const updatedUser: AuthUser = {
        ...user,
        workspaceId: target.id,
        accountType: target.accountType,
        organizationName: target.organizationName || (target.accountType === 'business' ? target.name : undefined),
        role: target.role,
      };

      if (user.authMode === 'local_dev' || user.isDemo) {
        writeStoredSession(updatedUser);
      } else {
        cachedAuthUser = updatedUser;
      }
      setUser(updatedUser);
    },
    [user]
  );

  const signOut = useCallback(async () => {
    writeStoredSession(null);
    cachedSupabaseAccessToken = null;
    if (authMode === 'supabase') {
      const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
      if (client) {
        try {
          await client.auth.signOut();
        } catch {
          // Ignore sign-out network errors; local session is cleared
        }
      }
    }
    setUser(null);
  }, [authMode]);

  const continueAsDemo = useCallback((): AuthUser => {
    const demoUser = createDemoOrganizerUser(authMode);
    if (authMode !== 'supabase_required') {
      writeStoredSession(demoUser);
    } else {
      cachedAuthUser = demoUser;
    }
    setUser(demoUser);
    return demoUser;
  }, [authMode]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      authMode,
      isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
      continueAsDemo,
      upgradeToBusinessWorkspace,
      switchWorkspace,
    }),
    [
      user,
      isLoading,
      authMode,
      isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
      continueAsDemo,
      upgradeToBusinessWorkspace,
      switchWorkspace,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function useOptionalAuth(): AuthContextValue | undefined {
  return useContext(AuthContext);
}
