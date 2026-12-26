'use client';

import React from 'react';
import { useEchoFrame } from '@/lib/store';
import {
  Calendar,
  Bot,
  AlertOctagon,
  AlertTriangle,
  GitBranch,
} from 'lucide-react';

export function StatCards() {
  const {
    projects,
    selectedProjectId,
    agents,
    tasks,
    incidents,
    proposals,
    conflicts,
    sarvamSettings,
    setActiveTab,
    setActiveApprovalTask,
  } = useEchoFrame();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const events = projects.filter((p) => p.type === 'event');
  const pendingApprovalTasks = tasks.filter((t) => t.status === 'awaiting_approval');
  const pendingProposals = proposals.filter((p) => p.status === 'pending_approval');
  const totalPendingApprovals = pendingApprovalTasks.length + pendingProposals.length;

  const openIncidents = incidents.filter(
    (inc) =>
      (!activeProject || inc.projectId === activeProject.id) &&
      inc.status !== 'RESOLVED' &&
      inc.status !== 'VERIFIED'
  );
  const criticalIncidents = openIncidents.filter((inc) => inc.severity === 'critical').length;
  const criticalConflicts = conflicts.filter((c) => c.severity === 'critical').length;

  const activeAttendeesCount = activeProject?.attendees?.length || 0;
  const totalSessionsCount = activeProject?.agenda?.length || 0;

  const cards = [
    {
      label: 'Active Events',
      value: events.length,
      sub: `${activeAttendeesCount} roster • ${totalSessionsCount} sessions`,
      icon: Calendar,
      color: 'var(--accent)',
      bg: 'var(--accent-subtle)',
      borderColor: 'var(--accent-border)',
      onClick: () => setActiveTab('projects'),
    },
    {
      label: 'Open Incidents',
      value: openIncidents.length,
      sub: criticalIncidents > 0 ? `${criticalIncidents} critical` : 'None critical',
      icon: AlertOctagon,
      color: openIncidents.length > 0 ? '#f87171' : 'var(--accent)',
      bg: openIncidents.length > 0 ? 'rgba(239, 68, 68, 0.08)' : 'var(--accent-subtle)',
      borderColor: openIncidents.length > 0 ? 'rgba(239, 68, 68, 0.2)' : 'var(--accent-border)',
      onClick: () => setActiveTab('operations'),
    },
    {
      label: 'Detected Conflicts',
      value: conflicts.length,
      sub: criticalConflicts > 0 ? `${criticalConflicts} critical overlap` : conflicts.length > 0 ? 'Review schedule' : 'Zero conflicts',
      icon: GitBranch,
      color: conflicts.length > 0 ? '#fbbf24' : 'var(--accent)',
      bg: conflicts.length > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--accent-subtle)',
      borderColor: conflicts.length > 0 ? 'rgba(245, 158, 11, 0.2)' : 'var(--accent-border)',
      onClick: () => setActiveTab('command'),
    },
    {
      label: 'Pending Approvals',
      value: totalPendingApprovals,
      sub:
        totalPendingApprovals > 0
          ? `${pendingApprovalTasks.length} tasks • ${pendingProposals.length} proposals`
          : 'All clear',
      icon: AlertTriangle,
      color: totalPendingApprovals > 0 ? '#fbbf24' : 'var(--text-tertiary)',
      bg: totalPendingApprovals > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-surface-2)',
      borderColor: totalPendingApprovals > 0 ? 'rgba(245, 158, 11, 0.2)' : 'var(--border-default)',
      onClick: () => {
        setActiveTab('operations');
        if (pendingApprovalTasks.length > 0) setActiveApprovalTask(pendingApprovalTasks[0]);
      },
    },
    {
      label: 'AI Agents',
      value: agents.length,
      sub: `Sarvam ${sarvamSettings.defaultLanguage}`,
      icon: Bot,
      color: 'var(--accent)',
      bg: 'var(--accent-subtle)',
      borderColor: 'var(--accent-border)',
      onClick: () => setActiveTab('agents'),
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            onClick={card.onClick}
            className="surface-card-interactive p-4 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="text-caption">{card.label}</span>
              <div
                className="flex h-7 w-7 items-center justify-center rounded-md"
                style={{ background: card.bg, color: card.color, border: `1px solid ${card.borderColor}` }}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-2.5">
              <div
                className="text-xl font-bold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {card.value}
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {card.label === 'AI Agents' && (
                  <span className="status-dot status-dot-live" />
                )}
                <span
                  className="text-caption truncate"
                  style={{ color: card.color !== 'var(--text-tertiary)' ? card.color : undefined }}
                >
                  {card.sub}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
