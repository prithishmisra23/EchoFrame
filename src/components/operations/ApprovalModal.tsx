'use client';

import React, { useState } from 'react';
import { Task } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { Badge, Button, Dialog, Input, Textarea, useToast } from '@/components/ui';
import {
  ShieldAlert,
  PhoneCall,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Link2,
} from 'lucide-react';

interface ApprovalModalProps {
  task: Task;
  onClose: () => void;
}

export function ApprovalModal({ task, onClose }: ApprovalModalProps) {
  const { approveTask, rejectTask, agents, tasks, sarvamSettings } = useEchoFrame();
  const { toast } = useToast();
  const agent = agents.find((a) => a.id === task.assignedAgentId);

  const [messageContent, setMessageContent] = useState(
    task.actionPayload?.messageContent || task.description || ''
  );
  const [recipientPhone, setRecipientPhone] = useState(task.actionPayload?.phone || '');
  const [supervisorComments, setSupervisorComments] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | undefined>(undefined);

  const isVoiceAction = task.actionPayload?.actionType === 'voice_call';

  const blockedDependencies = (task.dependsOn || [])
    .map((depId) => tasks.find((t) => t.id === depId))
    .filter(
      (dep): dep is Task =>
        Boolean(dep && dep.status !== 'completed' && dep.lifecycleState !== 'succeeded')
    );

  const handleApprove = async () => {
    if (isSubmitting) return;
    const cleanPhone = recipientPhone.trim().replace(/[\s\-\(\)]/g, '');

    setIsSubmitting(true);
    try {
      const updatedTask: Task = {
        ...task,
        actionPayload: task.actionPayload
          ? {
              ...task.actionPayload,
              phone: cleanPhone || task.actionPayload.phone,
              messageContent,
            }
          : {
              actionType: 'database_update',
              messageContent,
            },
      };
      await approveTask(task.id, supervisorComments, updatedTask);
      toast({
        title: 'Task authorized',
        description: `"${task.title}" has been approved and queued for execution.`,
        variant: 'success',
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to authorize task.';
      toast({
        title: 'Authorization failed',
        description: msg,
        variant: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = () => {
    if (!rejectReason.trim()) {
      setRejectError('Please provide a rejection reason for the audit log.');
      return;
    }
    setRejectError(undefined);
    rejectTask(task.id, rejectReason.trim());
    toast({
      title: 'Action rejected',
      description: `"${task.title}" was rejected and logged.`,
      variant: 'warning',
    });
    onClose();
  };

  const isSarvamLive = Boolean(sarvamSettings.apiKey && !sarvamSettings.sandboxMode);

  const footerContent = showRejectInput ? (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          setShowRejectInput(false);
          setRejectError(undefined);
        }}
      >
        Cancel
      </Button>
      <Button variant="danger" size="sm" onClick={handleReject}>
        Confirm Rejection
      </Button>
    </>
  ) : (
    <div className="flex w-full items-center justify-between gap-3">
      <Button
        variant="danger"
        size="sm"
        onClick={() => setShowRejectInput(true)}
        disabled={isSubmitting}
        leftIcon={<XCircle className="h-4 w-4" />}
      >
        Reject Action
      </Button>
      <Button
        variant="primary"
        size="sm"
        onClick={() => void handleApprove()}
        loading={isSubmitting}
        disabled={isSubmitting || blockedDependencies.length > 0}
        leftIcon={<CheckCircle2 className="h-4 w-4" />}
      >
        {isSubmitting
          ? 'Authorizing...'
          : isVoiceAction
          ? 'Approve & Stage Voice Briefing'
          : 'Approve & Execute Action'}
      </Button>
    </div>
  );

  return (
    <Dialog
      open={true}
      onClose={onClose}
      size="lg"
      title={
        <div className="flex items-start gap-3">
          <div
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[8px]"
            style={{
              background: 'var(--status-warning-bg)',
              color: 'var(--status-warning)',
              border: '1px solid var(--status-warning-border)',
            }}
          >
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="warning" size="sm">
                Human-in-the-Loop Review
              </Badge>
              <Badge
                variant={
                  task.priority === 'critical'
                    ? 'danger'
                    : task.priority === 'high'
                    ? 'warning'
                    : 'neutral'
                }
                size="sm"
                className="uppercase"
              >
                {task.priority}
              </Badge>
              {task.hall && (
                <Badge variant="accent" size="sm">
                  {task.hall}
                </Badge>
              )}
            </div>
            <div className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              {task.title}
            </div>
          </div>
        </div>
      }
      description={
        <span>
          Event: <strong style={{ color: 'var(--text-primary)' }}>{task.projectTitle}</strong>
          {task.assignedPersonName && (
            <span>
              {' '}
              • Owner:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{task.assignedPersonName}</strong>
            </span>
          )}
        </span>
      }
      footer={footerContent}
    >
      <div className="space-y-4">
        {/* Agent Info & Execution Mode */}
        <div
          className="rounded-[10px] p-3 flex flex-wrap items-center justify-between gap-2"
          style={{
            background: 'var(--bg-surface-2)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl" aria-hidden="true">
              {agent?.avatar || '🤖'}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {agent?.name || 'Operations Agent'}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                {agent?.title || 'Event Operations'}
              </div>
            </div>
          </div>
          <Badge variant={isSarvamLive ? 'accent' : 'info'} size="sm" className="font-mono">
            {isSarvamLive ? 'Sarvam AI Cloud' : 'EchoFrame Operational Gate'}
          </Badge>
        </div>

        {/* Blocked Dependencies Warning */}
        {blockedDependencies.length > 0 && (
          <div
            className="rounded-[10px] p-3 flex items-start gap-2.5 text-xs"
            style={{
              background: 'var(--status-danger-bg)',
              border: '1px solid var(--status-danger-border)',
              color: 'var(--status-danger)',
            }}
          >
            <Link2 className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Prerequisite Tasks Incomplete:</span> Complete{' '}
              {blockedDependencies.map((d) => `"${d.title}"`).join(', ')} before executing this
              action.
            </div>
          </div>
        )}

        {/* Action Payload Details */}
        <div
          className="rounded-[10px] p-3.5 space-y-3"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Action Target ({task.actionPayload?.actionType?.replace(/_/g, ' ') || 'operational update'})
            </span>
            <span className="font-mono text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
              {task.actionPayload?.recipient || task.assignedPersonName || 'Operations Team'}
            </span>
          </div>

          {isVoiceAction && (
            <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <Input
                label="Contact Number (Optional Reference)"
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="+91 98100 44211"
                leftIcon={<PhoneCall className="h-3.5 w-3.5" />}
                hint="Format: +91XXXXXXXXXX"
              />

              <div
                className="p-2.5 rounded-[8px] flex items-start gap-2 text-xs"
                style={{
                  background: 'var(--status-warning-bg)',
                  border: '1px solid var(--status-warning-border)',
                  color: 'var(--status-warning)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Voice Briefing Authorization:</span> Requires
                  explicit supervisor sign-off. Stages Sarvam TTS voice briefing via agent{' '}
                  <strong>{agent?.name || 'Operations Agent'}</strong>.
                </div>
              </div>
            </div>
          )}

          <div className="pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Textarea
              label={
                isVoiceAction
                  ? 'Sarvam Voice Briefing Script (Supervisor Editable)'
                  : 'Operational Action Content (Supervisor Editable)'
              }
              value={messageContent}
              onChange={(e) => setMessageContent(e.target.value)}
              rows={4}
              className="font-mono text-xs"
            />
          </div>
        </div>

        {!showRejectInput ? (
          <Input
            label="Supervisor Approval Note (Optional)"
            value={supervisorComments}
            onChange={(e) => setSupervisorComments(e.target.value)}
            placeholder="e.g. Verified hall availability and speaker slot..."
          />
        ) : (
          <div
            className="rounded-[10px] p-3.5 space-y-2"
            style={{
              background: 'var(--status-danger-bg)',
              border: '1px solid var(--status-danger-border)',
            }}
          >
            <Input
              label="Reason for Rejection (Logs to Audit Trail)"
              required
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (rejectError) setRejectError(undefined);
              }}
              error={rejectError}
              placeholder="e.g. Speaker slot moved to Day 2; revise schedule update..."
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
