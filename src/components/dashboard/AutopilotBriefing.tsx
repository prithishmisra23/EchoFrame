'use client';

import React, { useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { buildEventAutopilotBriefing } from '@/lib/selectors';
import type { EchoFrameTab, Project } from '@/lib/types';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  CardContent,
  CardHeader,
  StatusIndicator,
} from '@/components/ui';
import {
  AlertOctagon,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Compass,
  GitBranch,
  Radio,
  ShieldAlert,
  Truck,
  Users,
} from 'lucide-react';

export interface AutopilotBriefingProps {
  project: Project | null | undefined;
  onNavigateTab?: (tab: EchoFrameTab) => void;
  compact?: boolean;
}

const TAB_LABELS: Record<EchoFrameTab, string> = {
  overview: 'Overview',
  events: 'Events',
  operations: 'Operations',
  schedule: 'Schedule & Halls',
  attendees: 'Attendees',
  'team-vendors': 'Team & Vendors',
  'stage-host': 'AI Stage Host',
  'voice-inbox': 'Voice Inbox',
  'audience-qa': 'Audience Q&A',
  integrations: 'Integrations',
  settings: 'Settings',
  operator: 'AI Operator',
  dashboard: 'Overview',
  projects: 'Events',
  command: 'Voice Inbox',
  agents: 'Settings',
  'personal-studio': 'Personal Event Studio',
  clients: 'Clients',
  decorations: 'Decorations',
  budget: 'Budgets',
};

function getPriorityVariant(priority: 'high' | 'medium' | 'low'): BadgeVariant {
  switch (priority) {
    case 'high':
      return 'danger';
    case 'medium':
      return 'warning';
    default:
      return 'info';
  }
}

export function AutopilotBriefing({
  project,
  onNavigateTab,
  compact = false,
}: AutopilotBriefingProps) {
  const { tasks, incidents, conflicts, proposals, setActiveTab } = useEchoFrame();

  const navigate = (tab: EchoFrameTab) => {
    if (onNavigateTab) {
      onNavigateTab(tab);
    } else {
      setActiveTab(tab);
    }
  };

  const briefing = useMemo(
    () => buildEventAutopilotBriefing(project, tasks, incidents, conflicts, proposals),
    [project, tasks, incidents, conflicts, proposals]
  );

  if (!project) return null;

  const totalWatchItems =
    briefing.overdueTasks.length +
    briefing.unresolvedIncidents.length +
    briefing.unconfirmedSpeakers.length +
    briefing.delayedOrIssueVendors.length +
    briefing.activeConflicts.length +
    briefing.pendingApprovalsCount;

  const watchlistCounters = [
    {
      id: 'incidents',
      label: 'Open Incidents',
      count: briefing.unresolvedIncidents.length,
      icon: AlertOctagon,
      targetTab: 'operations' as EchoFrameTab,
      dangerWhenNonZero: true,
    },
    {
      id: 'overdue',
      label: 'Overdue Tasks',
      count: briefing.overdueTasks.length,
      icon: Clock,
      targetTab: 'operations' as EchoFrameTab,
      dangerWhenNonZero: true,
    },
    {
      id: 'approvals',
      label: 'Pending Approvals',
      count: briefing.pendingApprovalsCount,
      icon: ShieldAlert,
      targetTab: 'operations' as EchoFrameTab,
      dangerWhenNonZero: false,
    },
    {
      id: 'conflicts',
      label: 'Active Conflicts',
      count: briefing.activeConflicts.length,
      icon: GitBranch,
      targetTab: 'schedule' as EchoFrameTab,
      dangerWhenNonZero: true,
    },
    {
      id: 'speakers',
      label: 'Unconfirmed Speakers',
      count: briefing.unconfirmedSpeakers.length,
      icon: Users,
      targetTab: 'schedule' as EchoFrameTab,
      dangerWhenNonZero: false,
    },
    {
      id: 'vendors',
      label: 'Vendor Alerts',
      count: briefing.delayedOrIssueVendors.length,
      icon: Truck,
      targetTab: 'team-vendors' as EchoFrameTab,
      dangerWhenNonZero: false,
    },
  ];

  return (
    <Card
      padding={compact ? 'sm' : 'md'}
      style={{
        borderColor:
          briefing.recommendedActions.some((a) => a.priority === 'high')
            ? 'var(--status-warning-border)'
            : 'var(--border-default)',
      }}
    >
      <CardHeader
        title="Event Autopilot Briefing"
        subtitle={`Deterministic real-time situation report for ${project.title}`}
        icon={<Compass className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant={
                totalWatchItems === 0
                  ? 'success'
                  : briefing.recommendedActions.some((a) => a.priority === 'high')
                  ? 'warning'
                  : 'info'
              }
              size="sm"
              dot
            >
              {briefing.recommendedActions.length > 0
                ? `${briefing.recommendedActions.length} Priority Action${
                    briefing.recommendedActions.length === 1 ? '' : 's'
                  }`
                : 'All Systems Clear'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Radio className="h-3.5 w-3.5" />}
              onClick={() => navigate('stage-host')}
            >
              AI Stage Host
            </Button>
          </div>
        }
      />

      <CardContent className="space-y-4">
        {/* Top Row: Happening Now & Coming Next */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Happening Now */}
          <div
            className="rounded-[10px] p-3 space-y-2"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Happening Now ({briefing.happeningNow.length})
              </span>
              {briefing.happeningNow.length > 0 && (
                <StatusIndicator status="success" label="Live" pulse />
              )}
            </div>

            {briefing.happeningNow.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                No sessions are currently marked live. Review Schedule &amp; Halls to start a stage
                segment.
              </p>
            ) : (
              <div className="space-y-1.5">
                {briefing.happeningNow.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {item.stage} · {item.speaker}
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-mono flex-shrink-0"
                      style={{ color: 'var(--status-success)' }}
                    >
                      {item.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Coming Next */}
          <div
            className="rounded-[10px] p-3 space-y-2"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Coming Next ({briefing.comingNext.length})
              </span>
              <button
                type="button"
                onClick={() => navigate('schedule')}
                className="text-[11px] font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Full Run-of-Show →
              </button>
            </div>

            {briefing.comingNext.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                No upcoming sessions remaining in the schedule.
              </p>
            ) : (
              <div className="space-y-1.5">
                {briefing.comingNext.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.title}
                        </span>
                        {item.status === 'delayed' && (
                          <Badge variant="warning" size="sm">
                            Delayed
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {item.stage} · {item.speaker}
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-mono flex-shrink-0 inline-flex items-center gap-1"
                      style={{ color: 'var(--accent)' }}
                    >
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      {item.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Watchlist Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {watchlistCounters.map((counter) => {
            const Icon = counter.icon;
            const hasItems = counter.count > 0;
            const toneColor = !hasItems
              ? 'var(--status-success)'
              : counter.dangerWhenNonZero
              ? 'var(--status-danger)'
              : 'var(--status-warning)';

            return (
              <button
                key={counter.id}
                type="button"
                onClick={() => navigate(counter.targetTab)}
                className="rounded-[8px] p-2.5 text-left transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className="h-3.5 w-3.5" style={{ color: toneColor }} aria-hidden="true" />
                  <span
                    className="text-sm font-semibold tabular-nums"
                    style={{ color: hasItems ? toneColor : 'var(--text-primary)' }}
                  >
                    {counter.count}
                  </span>
                </div>
                <div
                  className="text-[11px] font-medium mt-1 truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {counter.label}
                </div>
              </button>
            );
          })}
        </div>

        {/* Prioritized Next Actions */}
        <div className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Prioritized Next Actions
          </div>

          {briefing.recommendedActions.length === 0 ? (
            <div
              className="rounded-[10px] p-3 flex items-center gap-2.5 text-xs"
              style={{
                background: 'var(--status-success-bg)',
                border: '1px solid var(--status-success-border)',
                color: 'var(--status-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <span>
                No overdue tasks, unresolved incidents, unconfirmed speakers, or schedule conflicts
                detected for this event.
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {briefing.recommendedActions.map((action) => (
                <div
                  key={action.id}
                  className="rounded-[10px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={getPriorityVariant(action.priority)} size="sm">
                        {action.priority.toUpperCase()}
                      </Badge>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {action.title}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {action.detail}
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(action.targetTab)}
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    className="flex-shrink-0 self-start sm:self-center"
                  >
                    {TAB_LABELS[action.targetTab] || 'Open'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
