'use client';

import React from 'react';
import { useEchoFrame } from '@/lib/store';
import { EchoFrameTab } from '@/lib/types';
import {
  LayoutDashboard,
  Bot,
  Mic2,
  Activity,
  CalendarRange,
  Sliders,
  Sparkles,
  Radio,
  Users,
  Cpu,
} from 'lucide-react';

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ isOpen = true }: SidebarProps) {
  const {
    activeTab,
    setActiveTab,
    tasks,
    agents,
    projects,
    selectedProjectId,
    setSelectedProjectId,
    incidents,
    proposals,
    conflicts,
    announcements,
    sarvamSettings,
  } = useEchoFrame();

  if (!isOpen) return null;

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const pendingApprovalTasks = tasks.filter((t) => t.status === 'awaiting_approval').length;
  const pendingProposals = proposals.filter((p) => p.status === 'pending_approval').length;
  const pendingApprovalsCount = pendingApprovalTasks + pendingProposals;

  const openIncidentsCount = incidents.filter(
    (inc) =>
      (!activeProject || inc.projectId === activeProject.id) &&
      inc.status !== 'RESOLVED' &&
      inc.status !== 'VERIFIED'
  ).length;

  const draftAnnouncementsCount = announcements.filter(
    (ann) => (!activeProject || ann.projectId === activeProject.id) && ann.status === 'draft'
  ).length;

  const attendeeCount = activeProject?.attendees?.length || 0;
  const opsBadgeCount = pendingApprovalsCount + openIncidentsCount;

  const navItems = [
    {
      id: 'operator',
      label: 'Event Operator',
      icon: Sparkles,
      highlight: true,
      description: 'Conversational Planner',
    },
    {
      id: 'dashboard',
      label: 'Live Dashboard',
      icon: LayoutDashboard,
      badge: conflicts.length > 0 ? `${conflicts.length}!` : undefined,
      badgeColor: conflicts.length > 0 ? 'warning' : 'neutral',
      description: 'Event health & KPIs',
    },
    {
      id: 'operations',
      label: 'Operations',
      icon: Activity,
      badge: opsBadgeCount > 0 ? `${opsBadgeCount}` : undefined,
      badgeColor: 'warning',
      description: 'Incidents, tasks & approvals',
    },
    {
      id: 'stage-host',
      label: 'AI Stage Host',
      icon: Radio,
      badge: draftAnnouncementsCount > 0 ? `${draftAnnouncementsCount}` : undefined,
      badgeColor: 'neutral',
      description: 'Sarvam PA & Q&A',
    },
    {
      id: 'attendees',
      label: 'Personal AI & Roster',
      icon: Users,
      badge: `${attendeeCount}`,
      badgeColor: 'neutral',
      description: 'Attendee AI Companion',
    },
    {
      id: 'command',
      label: 'Voice Command',
      icon: Mic2,
      description: 'Sarvam STT & intelligence',
    },
    {
      id: 'agents',
      label: 'Agent Studio',
      icon: Bot,
      badge: `${agents.length}`,
      description: 'Roles & Sarvam voices',
    },
    {
      id: 'projects',
      label: 'Events & Podcasts',
      icon: CalendarRange,
      description: 'Halls, speakers & agenda',
    },
    {
      id: 'settings',
      label: 'Integrations',
      icon: Sliders,
      description: 'Sarvam AI & Supabase',
    },
  ];

  return (
    <aside
      className="w-56 flex-shrink-0 hidden md:flex flex-col justify-between"
      style={{
        background: 'var(--bg-surface-0)',
        borderRight: '1px solid var(--border-subtle)',
      }}
    >
      {/* Navigation */}
      <div className="px-3 py-4 space-y-0.5">
        <div className="text-label px-3 pb-2">Active Event</div>
        {activeProject && (
          <div className="px-2 pb-3">
            <select
              value={activeProject.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              aria-label="Select active event"
              className="w-full rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 focus:outline-none cursor-pointer"
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-default)',
              }}
            >
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id} className="bg-zinc-900 text-zinc-100">
                  {proj.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="text-label px-3 pb-2">Navigation</div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as EchoFrameTab)}
              className="w-full group flex items-center justify-between rounded-lg px-3 py-2 text-left transition-default"
              style={{
                background: isActive ? 'var(--accent-subtle)' : 'transparent',
                border: isActive ? '1px solid var(--accent-border)' : '1px solid transparent',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md transition-default"
                  style={{
                    background: isActive ? 'var(--accent)' : 'var(--bg-surface-2)',
                    color: isActive ? 'var(--text-inverse)' : 'var(--text-tertiary)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: isActive ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      {item.label}
                    </span>
                    {item.highlight && (
                      <Sparkles className="h-2.5 w-2.5 flex-shrink-0" style={{ color: 'var(--accent)', opacity: 0.7 }} />
                    )}
                  </div>
                  <span className="text-caption block truncate" style={{ fontSize: '10px' }}>
                    {item.description}
                  </span>
                </div>
              </div>

              {/* Badge */}
              {item.badge && (
                <span
                  className={`badge flex-shrink-0 ${
                    item.badgeColor === 'warning' ? 'badge-warning' : 'badge-neutral'
                  }`}
                  style={{ fontSize: '9px', padding: '1px 6px' }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Status */}
      <div className="px-3 py-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
        <div
          className="rounded-lg p-3 space-y-2"
          style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-caption flex items-center gap-1.5">
              <Cpu className="h-3 w-3" style={{ color: 'var(--accent)' }} />
              Sarvam AI
            </span>
            <span
              className="badge badge-accent"
              style={{ fontSize: '8px', padding: '1px 5px' }}
            >
              {sarvamSettings.defaultLanguage}
            </span>
          </div>

          <div className="space-y-1 text-[10px]">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-tertiary)' }}>Open Incidents</span>
              <span
                className="font-semibold"
                style={{ color: openIncidentsCount > 0 ? '#f87171' : 'var(--accent)' }}
              >
                {openIncidentsCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-tertiary)' }}>Conflicts</span>
              <span
                className="font-semibold"
                style={{ color: conflicts.length > 0 ? '#fbbf24' : 'var(--accent)' }}
              >
                {conflicts.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-tertiary)' }}>Pending Approvals</span>
              <span
                className="font-semibold"
                style={{ color: pendingApprovalsCount > 0 ? '#fbbf24' : 'var(--accent)' }}
              >
                {pendingApprovalsCount}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-1 mt-3">
          <span className="text-caption" style={{ fontSize: '9px' }}>EchoFrame Event OS</span>
          <span className="text-caption flex items-center gap-1" style={{ fontSize: '9px', color: 'var(--accent)' }}>
            <span className="status-dot status-dot-live" style={{ width: '4px', height: '4px' }} />
            Online
          </span>
        </div>
      </div>
    </aside>
  );
}
