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

export type UserRole = 'organizer' | 'operations' | 'stage_host';

export type AuthMode = 'supabase' | 'local_dev';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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
  role: UserRole;
}

interface LocalStoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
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
}

export const LOCAL_USERS_STORAGE_KEY = 'echoframe_local_users';
export const LOCAL_SESSION_STORAGE_KEY = 'echoframe_local_session';
export const DEMO_ORGANIZER_ID = 'demo-organizer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES: ReadonlySet<UserRole> = new Set(['organizer', 'operations', 'stage_host']);

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isValidRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value as UserRole);
}

function isSupabaseEnvConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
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
  if (typeof window === 'undefined') return [];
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
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore restricted storage errors
  }
}

function readStoredSession(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name || parsed.email.split('@')[0] || 'Organizer',
      role: isValidRole(parsed.role) ? parsed.role : 'organizer',
      isDemo: Boolean(parsed.isDemo || parsed.id === DEMO_ORGANIZER_ID),
      authMode: parsed.authMode === 'supabase' ? 'supabase' : 'local_dev',
    };
  } catch {
    return null;
  }
}

function writeStoredSession(sessionUser: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!sessionUser) {
      window.localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(sessionUser));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

function mapSupabaseUser(sbUser: SupabaseAuthUser): AuthUser {
  const metaRole = sbUser.user_metadata?.role;
  const metaName = sbUser.user_metadata?.name;
  const email = sbUser.email || '';
  return {
    id: sbUser.id,
    email,
    name:
      typeof metaName === 'string' && metaName.trim()
        ? metaName.trim()
        : email.split('@')[0] || 'Organizer',
    role: isValidRole(metaRole) ? metaRole : 'organizer',
    isDemo: false,
    authMode: 'supabase',
  };
}

export function createDemoOrganizerUser(authMode: AuthMode): AuthUser {
  return {
    id: DEMO_ORGANIZER_ID,
    email: 'demo@echoframe.local',
    name: 'Demo Organizer',
    role: 'organizer',
    isDemo: true,
    authMode,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isSupabaseConfigured = isSupabaseEnvConfigured();
  const authMode: AuthMode = isSupabaseConfigured ? 'supabase' : 'local_dev';

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    let unsubscribeSupabase: (() => void) | undefined;

    async function hydrateAuth() {
      const localSession = readStoredSession();

      if (authMode === 'supabase') {
        const client = getSupabaseClient(DEFAULT_SUPABASE_SETTINGS);
        if (client) {
          try {
            const { data } = await client.auth.getSession();
            if (!active) return;
            if (data.session?.user) {
              const mapped = mapSupabaseUser(data.session.user);
              setUser(mapped);
            } else if (localSession?.id === DEMO_ORGANIZER_ID) {
              setUser(localSession);
            } else {
              setUser(null);
            }

            const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
              if (!active) return;
              if (session?.user) {
                const mapped = mapSupabaseUser(session.user);
                writeStoredSession(null);
                setUser(mapped);
              } else {
                const fallbackDemo = readStoredSession();
                setUser(fallbackDemo?.id === DEMO_ORGANIZER_ID ? fallbackDemo : null);
              }
            });
            unsubscribeSupabase = () => listener.subscription.unsubscribe();
          } catch {
            if (active) {
              setUser(localSession?.id === DEMO_ORGANIZER_ID ? localSession : null);
            }
          } finally {
            if (active) setIsLoading(false);
          }
          return;
        }
      }

      if (active) {
        setUser(localSession);
        setIsLoading(false);
      }
    }

    void hydrateAuth();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_SESSION_STORAGE_KEY || event.key === null) {
        const updated = readStoredSession();
        setUser((prev) => {
          if (authMode === 'supabase' && prev && !prev.isDemo && !updated) {
            return prev;
          }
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
        const mapped = mapSupabaseUser(data.user);
        writeStoredSession(null);
        setUser(mapped);
        return { success: true, user: mapped, message: 'Signed in via Supabase Auth.' };
      }

      // Local Development Auth mode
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

      const authUser: AuthUser = {
        id: matched.id,
        email: matched.email,
        name: matched.name,
        role: matched.role,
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
    async ({ name, email, password, role }: SignUpParams): Promise<AuthActionResult> => {
      const trimmedName = name.trim();
      const normalizedEmail = email.trim().toLowerCase();
      const safeRole: UserRole = isValidRole(role) ? role : 'organizer';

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
            },
          },
        });
        if (error) {
          return { success: false, error: error.message };
        }
        if (data.user && data.session) {
          const mapped = mapSupabaseUser(data.user);
          writeStoredSession(null);
          setUser(mapped);
          return { success: true, user: mapped, message: 'Account created and signed in.' };
        }
        return {
          success: true,
          requiresEmailConfirmation: true,
          message: 'Account created! Please check your email to confirm before signing in.',
        };
      }

      // Local Development Auth mode
      const users = readLocalUsers();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return { success: false, error: 'An account with this email already exists.' };
      }

      const passwordHash = await hashPassword(password);
      const newLocalUser: LocalStoredUser = {
        id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedName,
        email: normalizedEmail,
        role: safeRole,
        passwordHash,
        createdAt: new Date().toISOString(),
      };

      writeLocalUsers([newLocalUser, ...users]);

      const authUser: AuthUser = {
        id: newLocalUser.id,
        email: newLocalUser.email,
        name: newLocalUser.name,
        role: newLocalUser.role,
        isDemo: false,
        authMode: 'local_dev',
      };
      writeStoredSession(authUser);
      setUser(authUser);
      return { success: true, user: authUser, message: 'Local account created and signed in.' };
    },
    [authMode]
  );

  const signOut = useCallback(async () => {
    writeStoredSession(null);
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
    writeStoredSession(demoUser);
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
    }),
    [user, isLoading, authMode, isSupabaseConfigured, signIn, signUp, signOut, continueAsDemo]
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
