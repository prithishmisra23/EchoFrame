'use client';

import React from 'react';
import { Task, TaskPriority } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { isTaskOverdue } from '@/lib/selectors';
import { Badge, BadgeVariant, Button } from '@/components/ui';
import {
  PhoneCall,
  Calendar,
  Mail,
  Database,
  ShieldAlert,
  ArrowRight,
  Clock,
  MapPin,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  Bell,
  Link2,
} from 'lucide-react';

interface TaskItemCardProps {
  task: Task;
  onReviewApproval: (task: Task) => void;
  onInspectExecution: (task: Task) => void;
}

const PRIORITY_BADGE_MAP: Record<TaskPriority, BadgeVariant> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

export function TaskItemCard({ task, onReviewApproval, onInspectExecution }: TaskItemCardProps) {
  const { agents } = useEchoFrame();
  const agent = agents.find((a) => a.id === task.assignedAgentId);

  const isAwaitingApproval = task.status === 'awaiting_approval';
  const isInProgress = task.status === 'in_progress';
  const overdue = isTaskOverdue(task);

  const getActionIcon = () => {
    switch (task.actionPayload?.actionType) {
      case 'voice_call':
        return <PhoneCall className="h-3 w-3" style={{ color: 'var(--accent)' }} />;
      case 'calendar_shift':
      case 'schedule_shift':
        return <Calendar className="h-3 w-3" style={{ color: 'var(--status-info)' }} />;
      case 'email_outreach':
        return <Mail className="h-3 w-3" style={{ color: 'var(--accent)' }} />;
      case 'notification_prep':
        return <Bell className="h-3 w-3" style={{ color: 'var(--status-warning)' }} />;
      case 'incident_action':
        return <AlertTriangle className="h-3 w-3" style={{ color: 'var(--status-danger)' }} />;
      case 'stage_announcement':
      case 'publish_content':
        return <Megaphone className="h-3 w-3" style={{ color: 'var(--status-success)' }} />;
      default:
        return <Database className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />;
    }
  };

  return (
    <div
      className="rounded-[10px] p-3.5 transition-default flex flex-col justify-between gap-2.5"
      style={{
        background: isInProgress ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
        border: `1px solid ${
          isAwaitingApproval
            ? 'var(--status-warning-border)'
            : isInProgress
            ? 'var(--border-strong)'
            : 'var(--border-default)'
        }`,
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div>
        {/* Top Header: Priority, Action Type & Project */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant={PRIORITY_BADGE_MAP[task.priority]} size="sm" className="uppercase">
              {task.priority}
            </Badge>

            {overdue && (
              <Badge variant="danger" size="sm">
                Overdue
              </Badge>
            )}

            {task.actionPayload && (
              <span
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {getActionIcon()}
                <span className="capitalize">{task.actionPayload.actionType.replace(/_/g, ' ')}</span>
              </span>
            )}
          </div>

          <span
            className="text-[10px] truncate max-w-[96px] font-mono"
            style={{ color: 'var(--text-tertiary)' }}
            title={task.projectTitle}
          >
            {task.projectTitle}
          </span>
        </div>

        {/* Task Title */}
        <h4
          className="text-xs font-semibold leading-snug line-clamp-2"
          style={{ color: 'var(--text-primary)' }}
        >
          {task.title}
        </h4>

        {/* Description snippet */}
        <p
          className="mt-1 text-[11px] line-clamp-2 leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          {task.description}
        </p>

        {/* Operational Metadata */}
        {(task.hall || task.dueDate || task.assignedPersonName || task.assignedTeam || task.completionVerified) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {task.hall && (
              <span
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[10px]"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <MapPin className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
                <span className="truncate max-w-[110px]">{task.hall}</span>
              </span>
            )}

            {task.dueDate && (
              <span
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[10px]"
                style={{
                  background: overdue ? 'var(--status-danger-bg)' : 'var(--bg-surface-0)',
                  border: `1px solid ${overdue ? 'var(--status-danger-border)' : 'var(--border-subtle)'}`,
                  color: overdue ? 'var(--status-danger)' : 'var(--text-secondary)',
                }}
              >
                <Clock className="h-2.5 w-2.5" />
                <span>{task.dueDate}</span>
              </span>
            )}

            {(task.assignedPersonName || task.assignedTeam) && (
              <span
                className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[10px]"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <UserCheck className="h-2.5 w-2.5" style={{ color: 'var(--status-info)' }} />
                <span className="truncate max-w-[120px]">
                  {task.assignedPersonName || task.assignedTeam}
                </span>
              </span>
            )}

            {task.completionVerified && (
              <Badge
                variant="success"
                size="sm"
                title={task.verifiedBy ? `Verified by ${task.verifiedBy}` : 'Completion Verified'}
              >
                <CheckCircle2 className="h-2.5 w-2.5" />
                <span>Verified</span>
              </Badge>
            )}
          </div>
        )}

        {/* Dependencies */}
        {task.dependsOn && task.dependsOn.length > 0 && (
          <div
            className="mt-2 flex items-center gap-1.5 text-[10px] rounded-[6px] px-2 py-1"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Link2 className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--status-warning)' }} />
            <span>
              {task.status === 'completed'
                ? 'Prerequisites satisfied'
                : `Blocked by ${task.dependsOn.length} dependency`}
            </span>
          </div>
        )}

        {/* Awaiting approval callout */}
        {isAwaitingApproval && task.actionPayload && (
          <div
            className="mt-2.5 rounded-[8px] p-2 text-[11px]"
            style={{
              background: 'var(--status-warning-bg)',
              border: '1px solid var(--status-warning-border)',
            }}
          >
            <div
              className="font-semibold flex items-center gap-1 mb-0.5"
              style={{ color: 'var(--status-warning)' }}
            >
              <ShieldAlert className="h-3 w-3" />
              <span>Requires Human Approval</span>
            </div>
            <div
              className="line-clamp-2 font-mono text-[10px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {task.actionPayload.recipient && `${task.actionPayload.recipient} • `}
              {task.actionPayload.messageContent}
            </div>
          </div>
        )}
      </div>

      {/* Footer: Assigned Agent & Actions */}
      <div
        className="pt-2 flex items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        {agent ? (
          <div className="flex items-center gap-1.5 min-w-0" title={`Assigned to ${agent.name}`}>
            <span className="text-sm">{agent.avatar}</span>
            <span
              className="text-[11px] font-medium truncate max-w-[90px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {agent.name.split(' ')[0]}
            </span>
          </div>
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Ops Team
          </span>
        )}

        {isAwaitingApproval ? (
          <Button
            size="sm"
            variant="primary"
            onClick={() => onReviewApproval(task)}
            rightIcon={<ArrowRight className="h-3 w-3" />}
            style={{
              background: 'var(--status-warning)',
              color: 'var(--text-inverse)',
            }}
          >
            Review
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => onInspectExecution(task)}>
            Logs ({task.executionLog.length})
          </Button>
        )}
      </div>
    </div>
  );
}
