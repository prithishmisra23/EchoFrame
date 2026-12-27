'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { EchoFrameTab, EventLifecycleStatus, Project } from '@/lib/types';
import {
  deriveEventLifecycleStatus,
  getOpenIncidents,
  getPendingApprovals,
  getPendingQaCount,
  isDemoProject,
} from '@/lib/selectors';
import { Badge, BadgeVariant, Drawer, Select } from '@/components/ui';
import {
  Activity,
  Briefcase,
  Building2,
  CalendarRange,
  Clock,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Mic2,
  Palette,
  PanelLeft,
  PanelLeftClose,
  Plug,
  QrCode,
  Radio,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';

export interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onOpenQrShare?: (project: Project) => void;
}

interface NavItemConfig {
  id: EchoFrameTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeVariant?: BadgeVariant;
}

interface NavGroupConfig {
  title: string;
  items: NavItemConfig[];
}

function getLifecycleVariant(status: EventLifecycleStatus): BadgeVariant {
  switch (status) {
    case 'Live':
      return 'success';
    case 'Preparing':
      return 'warning';
    case 'Upcoming':
      return 'info';
    case 'Completed':
      return 'neutral';
    case 'Archived':
      return 'neutral';
  }
}

export function Sidebar({
  isCollapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  onOpenQrShare,
}: SidebarProps) {
  const router = useRouter();
  const auth = useOptionalAuth();
  const {
    activeTab,
    setActiveTab,
    tasks,
    clients,
    getVisibleProjectsForUser,
    selectedProjectId,
    setSelectedProjectId,
    incidents,
    proposals,
    conflicts,
    announcements,
    qaQuestions,
    sarvamSettings,
  } = useEchoFrame();

  const accountType = auth?.user?.accountType ?? 'personal';
  const workspaces = auth?.user?.workspaces || [];

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const activeProject =
    visibleProjects.find((p) => p.id === selectedProjectId) || visibleProjects[0];
  const isDemo = isDemoProject(activeProject);
  const lifecycleStatus = deriveEventLifecycleStatus(activeProject);

  const handleLogout = async () => {
    if (auth?.signOut) {
      await auth.signOut();
    }
    onCloseMobile?.();
    router.push('/login');
  };

  const openIncidentsCount = getOpenIncidents(incidents, activeProject?.id).length;
  const pendingApprovals = getPendingApprovals(tasks, proposals, activeProject?.id);
  const opsBadgeCount = openIncidentsCount + pendingApprovals.total;
  const pendingQaCount = getPendingQaCount(qaQuestions, activeProject?.id);

  const draftAnnouncementsCount = announcements.filter(
    (ann) => (!activeProject || ann.projectId === activeProject.id) && ann.status === 'draft'
  ).length;

  const attendeeCount = activeProject?.attendees?.length || 0;

  const navGroups: NavGroupConfig[] =
    accountType === 'personal'
      ? [
          {
            title: 'My Event',
            items: [
              {
                id: 'overview',
                label: 'Overview',
                icon: LayoutDashboard,
              },
              {
                id: 'personal-studio',
                label: 'Personal Event Studio',
                icon: Sparkles,
              },
              {
                id: 'schedule',
                label: 'Schedule & Halls',
                icon: Clock,
                badge: conflicts.length > 0 ? conflicts.length : undefined,
                badgeVariant: conflicts.length > 0 ? 'danger' : 'neutral',
              },
              {
                id: 'stage-host',
                label: 'AI Host',
                icon: Radio,
                badge: draftAnnouncementsCount > 0 ? draftAnnouncementsCount : undefined,
                badgeVariant: 'info',
              },
              {
                id: 'attendees',
                label: 'Guest Portal',
                icon: Users,
                badge: attendeeCount > 0 ? attendeeCount : undefined,
                badgeVariant: 'neutral',
              },
              {
                id: 'audience-qa',
                label: 'Audience Q&A',
                icon: MessageSquare,
                badge: pendingQaCount > 0 ? pendingQaCount : undefined,
                badgeVariant: 'accent',
              },
              {
                id: 'voice-inbox',
                label: 'Voice Command',
                icon: Mic2,
              },
            ],
          },
          {
            title: 'Account',
            items: [
              {
                id: 'settings',
                label: 'Settings',
                icon: Settings,
              },
            ],
          },
        ]
      : [
          {
            title: 'Agency Workspace',
            items: [
              {
                id: 'overview',
                label: 'Overview',
                icon: LayoutDashboard,
              },
              {
                id: 'events',
                label: 'Events',
                icon: CalendarRange,
                badge: visibleProjects.length,
                badgeVariant: 'neutral',
              },
              {
                id: 'clients',
                label: 'Clients',
                icon: Building2,
                badge: clients.length > 0 ? clients.length : undefined,
                badgeVariant: 'neutral',
              },
              {
                id: 'operations',
                label: 'Operations',
                icon: Activity,
                badge: opsBadgeCount > 0 ? opsBadgeCount : undefined,
                badgeVariant: openIncidentsCount > 0 ? 'warning' : 'accent',
              },
              {
                id: 'schedule',
                label: 'Schedule & Halls',
                icon: Clock,
                badge: conflicts.length > 0 ? conflicts.length : undefined,
                badgeVariant: conflicts.length > 0 ? 'danger' : 'neutral',
              },
              {
                id: 'decorations',
                label: 'Decorations',
                icon: Palette,
              },
              {
                id: 'team-vendors',
                label: 'Team & Vendors',
                icon: Briefcase,
              },
              {
                id: 'budget',
                label: 'Budgets',
                icon: Wallet,
              },
            ],
          },
          {
            title: 'Event Experience',
            items: [
              {
                id: 'stage-host',
                label: 'Stage & Announcements',
                icon: Radio,
                badge: draftAnnouncementsCount > 0 ? draftAnnouncementsCount : undefined,
                badgeVariant: 'info',
              },
              {
                id: 'voice-inbox',
                label: 'Voice Inbox',
                icon: Mic2,
              },
              {
                id: 'audience-qa',
                label: 'Audience Q&A',
                icon: MessageSquare,
                badge: pendingQaCount > 0 ? pendingQaCount : undefined,
                badgeVariant: 'accent',
              },
            ],
          },
          {
            title: 'Configuration',
            items: [
              {
                id: 'integrations',
                label: 'Integrations',
                icon: Plug,
              },
              {
                id: 'settings',
                label: 'Settings',
                icon: Settings,
              },
            ],
          },
        ];

  const handleSelectNav = (tab: EchoFrameTab) => {
    setActiveTab(tab);
    onCloseMobile?.();
  };

  const renderSidebarBody = (collapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {/* Brand & Collapse Control */}
        <div
          className={[
            'flex items-center px-1.5 pb-2',
            collapsed ? 'justify-center' : 'justify-between',
          ].join(' ')}
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleSelectNav('overview')}
              className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
            >
              <div
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[8px]"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--text-inverse)',
                }}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-sm font-semibold tracking-tight truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  EchoFrame
                </div>
                <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                  {accountType === 'business'
                    ? auth?.user?.organizationName || 'Agency Workspace'
                    : 'Personal Event Studio'}
                </div>
              </div>
            </button>
          )}

          {!isMobileDrawer && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {collapsed ? (
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Workspace Mode & Switcher */}
        {!collapsed && auth?.user && (
          <div
            className="rounded-[10px] p-2.5 space-y-2"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                style={{ color: 'var(--text-tertiary)' }}
              >
                {accountType === 'business' ? (
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Home className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Workspace</span>
              </span>
              <Badge variant={accountType === 'business' ? 'accent' : 'info'} size="sm">
                {accountType === 'business' ? 'Business' : 'Personal'}
              </Badge>
            </div>

            {workspaces.length > 1 ? (
              <Select
                value={auth.user.workspaceId}
                onChange={(e) => {
                  auth.switchWorkspace(e.target.value);
                  onCloseMobile?.();
                }}
                aria-label="Switch workspace"
                className="h-8 text-xs font-medium"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.accountType === 'business' ? 'Business' : 'Personal'})
                  </option>
                ))}
              </Select>
            ) : (
              <div className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                {auth.user.organizationName || `${auth.user.name}'s Events`}
              </div>
            )}
          </div>
        )}

        {/* Active Event Selector & Workspace Identity */}
        {!collapsed && activeProject && (
          <div
            className="rounded-[10px] p-2.5 space-y-2"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Active Event
              </span>
              <Badge variant={getLifecycleVariant(lifecycleStatus)} size="sm" dot>
                {lifecycleStatus}
              </Badge>
            </div>

            <Select
              value={activeProject.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              aria-label="Select active event"
              className="h-8 text-xs font-medium"
            >
              {visibleProjects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.title}
                </option>
              ))}
            </Select>

            <button
              type="button"
              onClick={() => {
                if (onOpenQrShare) {
                  onOpenQrShare(activeProject);
                } else {
                  window.open(
                    `/event/${encodeURIComponent(activeProject.id)}`,
                    '_blank',
                    'noopener,noreferrer'
                  );
                }
                onCloseMobile?.();
              }}
              className="w-full flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
              style={{
                background: 'var(--bg-surface-0)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Public QR &amp; Link</span>
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                Attendee
              </span>
            </button>

            {isDemo && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Badge variant="info" size="sm">
                  Demo Workspace
                </Badge>
                <span className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                  Seeded sample
                </span>
              </div>
            )}
          </div>
        )}

        {/* Navigation Groups */}
        <nav aria-label="Primary navigation" className="space-y-4">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div
                  className="px-2.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  {group.title}
                </div>
              )}

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={[
                        'w-full flex items-center rounded-[8px] transition-default cursor-pointer',
                        collapsed ? 'justify-center px-2 py-2' : 'justify-between px-2.5 py-1.5',
                      ].join(' ')}
                      style={{
                        background: isActive ? 'var(--accent-subtle)' : 'transparent',
                        color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                        border: isActive
                          ? '1px solid var(--accent-border)'
                          : '1px solid transparent',
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                        {!collapsed && (
                          <span
                            className="text-[13px] font-medium truncate"
                            style={{
                              color: isActive ? 'var(--accent)' : 'var(--text-primary)',
                            }}
                          >
                            {item.label}
                          </span>
                        )}
                      </span>

                      {!collapsed && item.badge !== undefined && (
                        <Badge variant={item.badgeVariant || 'neutral'} size="sm">
                          {item.badge}
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer: AI Event Operator Shortcut & Status */}
      <div
        className="px-2.5 py-3 space-y-2"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() =>
            handleSelectNav(accountType === 'personal' ? 'personal-studio' : 'operator')
          }
          title={
            collapsed
              ? accountType === 'personal'
                ? 'Personal Event Studio'
                : 'AI Event Operator'
              : undefined
          }
          aria-label={
            accountType === 'personal' ? 'Open Personal Event Studio' : 'Open AI Event Operator'
          }
          className={[
            'w-full flex items-center rounded-[8px] transition-default cursor-pointer',
            collapsed ? 'justify-center px-2 py-2' : 'justify-between px-2.5 py-2',
          ].join(' ')}
          style={{
            background:
              activeTab === (accountType === 'personal' ? 'personal-studio' : 'operator')
                ? 'var(--accent-subtle)'
                : 'var(--bg-surface-1)',
            color:
              activeTab === (accountType === 'personal' ? 'personal-studio' : 'operator')
                ? 'var(--accent)'
                : 'var(--text-primary)',
            border: `1px solid ${
              activeTab === (accountType === 'personal' ? 'personal-studio' : 'operator')
                ? 'var(--accent-border)'
                : 'var(--border-default)'
            }`,
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Sparkles
              className="h-4 w-4 flex-shrink-0"
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
            {!collapsed && (
              <span className="text-xs font-semibold truncate">
                {accountType === 'personal' ? 'Personal Event Studio' : 'AI Event Operator'}
              </span>
            )}
          </span>
        </button>

        {!collapsed && auth?.user && (
          <div
            className="rounded-[8px] p-2 space-y-1.5"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="text-xs font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {auth.user.name}
              </span>
              <Badge variant={auth.authMode === 'supabase' ? 'success' : 'info'} size="sm">
                {auth.authMode === 'local_dev' ? 'Local Dev' : 'Supabase Auth'}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="capitalize truncate" style={{ color: 'var(--text-tertiary)' }}>
                {auth.user.role.replace('_', ' ')}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--status-danger)' }}
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        )}

        {collapsed && auth?.user && (
          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
            className="w-full flex items-center justify-center rounded-[8px] px-2 py-2 transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
            style={{
              background: 'var(--bg-surface-1)',
              color: 'var(--status-danger)',
              border: '1px solid var(--border-default)',
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {!collapsed && (
          <div className="flex items-center justify-between px-1.5 text-[11px]">
            <span style={{ color: 'var(--text-tertiary)' }}>
              Sarvam {sarvamSettings.defaultLanguage}
            </span>
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--status-success)' }}>
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: 'var(--status-success)' }}
                aria-hidden="true"
              />
              Ready
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={[
          'hidden md:flex flex-col flex-shrink-0 transition-default',
          isCollapsed ? 'w-16' : 'w-60',
        ].join(' ')}
        style={{
          background: 'var(--bg-surface-0)',
          borderRight: '1px solid var(--border-subtle)',
        }}
      >
        {renderSidebarBody(isCollapsed, false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      <Drawer
        open={mobileOpen}
        onClose={() => onCloseMobile?.()}
        side="left"
        widthClassName="w-72 max-w-[85vw]"
        title="EchoFrame Workspace"
        description={activeProject?.title}
      >
        <div className="-mx-5 -my-4 h-[calc(100%+2rem)]">
          {renderSidebarBody(false, true)}
        </div>
      </Drawer>
    </>
  );
}
