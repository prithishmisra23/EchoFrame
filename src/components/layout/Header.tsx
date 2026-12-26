'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { EchoFrameTab, EventLifecycleStatus } from '@/lib/types';
import { useTheme, ThemeMode } from '@/lib/theme';
import {
  deriveEventLifecycleStatus,
  getOpenIncidents,
  getPendingApprovals,
  globalSearchEventOs,
  GlobalSearchResult,
  isDemoProject,
} from '@/lib/selectors';
import { Badge, BadgeVariant, Button, ConfirmDialog } from '@/components/ui';
import {
  AlertTriangle,
  CheckCircle2,
  Menu,
  Monitor,
  Moon,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';

interface HeaderProps {
  onOpenMobileNav: () => void;
  onOpenCreateProject: () => void;
}

const TAB_TITLES: Record<EchoFrameTab, { group: string; title: string }> = {
  overview: { group: 'Workspace', title: 'Overview' },
  events: { group: 'Workspace', title: 'Events' },
  operations: { group: 'Workspace', title: 'Operations' },
  schedule: { group: 'Workspace', title: 'Schedule & Halls' },
  attendees: { group: 'Workspace', title: 'Attendees' },
  'team-vendors': { group: 'Workspace', title: 'Team & Vendors' },
  'stage-host': { group: 'Event Experience', title: 'Stage & Announcements' },
  'voice-inbox': { group: 'Event Experience', title: 'Voice Inbox' },
  'audience-qa': { group: 'Event Experience', title: 'Audience Q&A' },
  integrations: { group: 'Configuration', title: 'Integrations' },
  settings: { group: 'Configuration', title: 'Settings' },
  operator: { group: 'Workspace', title: 'AI Event Operator' },
  dashboard: { group: 'Workspace', title: 'Overview' },
  projects: { group: 'Workspace', title: 'Events' },
  command: { group: 'Event Experience', title: 'Voice Inbox' },
  agents: { group: 'Configuration', title: 'Settings' },
};

function getLifecycleVariant(status: EventLifecycleStatus): BadgeVariant {
  switch (status) {
    case 'Live':
      return 'success';
    case 'Preparing':
      return 'warning';
    case 'Upcoming':
      return 'info';
    default:
      return 'neutral';
  }
}

export function Header({ onOpenMobileNav, onOpenCreateProject }: HeaderProps) {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    tasks,
    incidents,
    proposals,
    agents,
    qaQuestions,
    announcements,
    activeTab,
    setActiveTab,
    setActiveApprovalTask,
    resetToDefaultData,
  } = useEchoFrame();

  const { theme, setTheme } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const lifecycleStatus = deriveEventLifecycleStatus(activeProject);
  const isDemo = isDemoProject(activeProject);
  const pendingApprovals = getPendingApprovals(tasks, proposals, activeProject?.id);
  const openIncidents = getOpenIncidents(incidents, activeProject?.id);

  const pageMeta = TAB_TITLES[activeTab] || { group: 'Workspace', title: 'Overview' };

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return globalSearchEventOs(searchQuery, {
      projects,
      tasks,
      incidents,
      agents,
      qaQuestions,
      announcements,
      activeProjectId: activeProject?.id,
      limit: 12,
    });
  }, [searchQuery, projects, tasks, incidents, agents, qaQuestions, announcements, activeProject?.id]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectSearchResult = (result: GlobalSearchResult) => {
    if (result.projectId) {
      setSelectedProjectId(result.projectId);
    }
    setActiveTab(result.targetTab === 'agents' ? 'settings' : result.targetTab);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const themeOptions: { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <>
      <header
        className="sticky top-0 z-40 w-full"
        style={{
          background: 'var(--bg-surface-1)',
          borderBottom: '1px solid var(--border-default)',
        }}
      >
        <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-5">
          {/* Left: Mobile drawer trigger + Breadcrumb & Page Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation menu"
              className="flex md:hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
              style={{
                background: 'var(--bg-surface-0)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-default)',
              }}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex md:hidden items-center gap-1.5 flex-shrink-0">
              <div
                className="flex h-6 w-6 items-center justify-center rounded-[6px]"
                style={{ background: 'var(--accent)', color: 'var(--text-inverse)' }}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                EchoFrame
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2 min-w-0">
              <span className="text-xs font-medium" style={{ color: 'var(--text-tertiary)' }}>
                {pageMeta.group}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>/</span>
              <h1
                className="text-sm font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {pageMeta.title}
              </h1>
            </div>

            {/* Active Event Selector + Lifecycle Badge */}
            {activeProject && (
              <div className="hidden xl:flex items-center gap-2 pl-3 ml-2 min-w-0" style={{ borderLeft: '1px solid var(--border-subtle)' }}>
                <select
                  value={activeProject.id}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  aria-label="Active event selector"
                  className="h-8 rounded-[8px] px-2.5 text-xs font-medium max-w-[220px] xl:max-w-[260px] truncate overflow-hidden text-ellipsis whitespace-nowrap cursor-pointer focus:outline-none"
                  style={{
                    background: 'var(--bg-surface-0)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-default)',
                  }}
                >
                  {projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.title}
                    </option>
                  ))}
                </select>

                <Badge variant={getLifecycleVariant(lifecycleStatus)} size="sm" dot>
                  {lifecycleStatus}
                </Badge>

                {isDemo && (
                  <Badge variant="info" size="sm">
                    Demo
                  </Badge>
                )}
              </div>
            )}
          </div>

          {/* Center: Global Search */}
          <div
            ref={searchContainerRef}
            className="relative flex-1 sm:w-64 lg:w-72 max-w-md hidden sm:block"
          >
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-3.5 w-3.5"
                style={{ color: 'var(--text-tertiary)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search events, incidents, tasks..."
                aria-label="Global search"
                className="h-8 w-full rounded-[8px] pl-8 pr-8 text-xs transition-default focus:outline-none"
                style={{
                  background: 'var(--bg-surface-0)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-[4px] cursor-pointer hover:bg-[var(--bg-surface-2)]"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {searchOpen && searchQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Search results"
                className="absolute left-0 right-0 top-10 z-50 rounded-[10px] p-1.5 max-h-80 overflow-y-auto"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs" style={{ color: 'var(--text-tertiary)' }}>
                    No matches for &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {searchResults.map((result) => (
                      <button
                        key={result.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => handleSelectSearchResult(result)}
                        className="w-full flex items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {result.title}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                            {result.subtitle}
                          </div>
                        </div>
                        <Badge variant="neutral" size="sm" className="flex-shrink-0 capitalize">
                          {result.category}
                        </Badge>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Approvals Indicator, Theme Selector, Actions */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Pending Approvals Indicator */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('operations');
                if (pendingApprovals.tasks.length > 0) {
                  setActiveApprovalTask(pendingApprovals.tasks[0]);
                }
              }}
              className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[8px] text-xs font-medium transition-default cursor-pointer"
              style={
                pendingApprovals.total > 0
                  ? {
                      background: 'var(--status-warning-bg)',
                      color: 'var(--status-warning)',
                      border: '1px solid var(--status-warning-border)',
                    }
                  : openIncidents.length > 0
                  ? {
                      background: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                      border: '1px solid var(--status-danger-border)',
                    }
                  : {
                      background: 'var(--status-success-bg)',
                      color: 'var(--status-success)',
                      border: '1px solid var(--status-success-border)',
                    }
              }
              title={
                pendingApprovals.total > 0
                  ? 'Review pending approvals'
                  : openIncidents.length > 0
                  ? 'View open incidents'
                  : 'All approvals clear'
              }
            >
              {pendingApprovals.total > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pendingApprovals.total} Pending</span>
                </>
              ) : openIncidents.length > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{openIncidents.length} Open Incident{openIncidents.length > 1 ? 's' : ''}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>All Clear</span>
                </>
              )}
            </button>

            {/* Theme Selector: Light | Dark | System */}
            <div
              role="group"
              aria-label="Theme mode"
              className="hidden sm:inline-flex items-center p-0.5 rounded-[8px]"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-default)',
              }}
            >
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    aria-pressed={active}
                    title={`Theme: ${opt.label}`}
                    aria-label={`${opt.label} theme`}
                    className="inline-flex items-center gap-1 h-7 px-2 rounded-[6px] text-[11px] font-medium transition-default cursor-pointer"
                    style={{
                      background: active ? 'var(--bg-surface-1)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-tertiary)',
                      boxShadow: active ? 'var(--shadow-sm)' : 'none',
                    }}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden xl:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenCreateProject}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="hidden md:inline-flex"
            >
              New Event
            </Button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              aria-label="Open Settings"
              title="Settings"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
              style={{
                background: activeTab === 'settings' ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                color: activeTab === 'settings' ? 'var(--accent)' : 'var(--text-secondary)',
                border: `1px solid ${
                  activeTab === 'settings' ? 'var(--accent-border)' : 'var(--border-default)'
                }`,
              }}
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              aria-label="Reset demo workspace data"
              title="Reset demo workspace data"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
              style={{
                background: 'var(--bg-surface-0)',
                color: 'var(--text-tertiary)',
                border: '1px solid var(--border-default)',
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetToDefaultData();
          setConfirmResetOpen(false);
        }}
        title="Reset Demo Workspace?"
        description="This restores all events, incidents, approvals, schedules, and settings to the default EchoFrame sample workspace."
        confirmLabel="Reset Data"
        variant="danger"
      />
    </>
  );
}
