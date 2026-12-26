'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useEchoFrame } from '@/lib/store';
import { OperationalProposal, Project, WorkflowPlan } from '@/lib/types';
import { AudioWaveform } from './AudioWaveform';
import {
  WorkflowPlanner,
  VoiceIntelligencePanel,
  OperationalProposalReview,
} from './WorkflowPlanner';
import { speechService } from '@/lib/speech-service';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Drawer,
  EmptyState,
  Input,
  Select,
  StatusIndicator,
  TabPanel,
  Tabs,
  useToast,
} from '@/components/ui';
import {
  Mic,
  MicOff,
  CornerDownLeft,
  AlertCircle,
  Workflow,
  Inbox,
  History,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronRight,
} from 'lucide-react';

export function VoiceCommandCenter() {
  const {
    agents,
    projects,
    proposals,
    selectedProjectId,
    setSelectedProjectId,
    executeWorkflowPlan,
    approveProposal,
    rejectProposal,
    setActiveTab,
  } = useEchoFrame();
  const { toast } = useToast();

  const [inboxTab, setInboxTab] = useState<'inbox' | 'history' | 'workflow'>('inbox');
  const [inspectProposalId, setInspectProposalId] = useState<string | null>(null);

  // Workflow Orchestrator secondary tab state
  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<WorkflowPlan | null>(null);
  const [createdProject, setCreatedProject] = useState<Project | null>(null);
  const [speechFeedback, setSpeechFeedback] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const workflowSuggestionChips = [
    'Create an AI conference with speaker coordination and schedule tasks',
    'Set up a podcast episode with guest research, soundcheck, and production',
    'Verify speaker presentations & prepare keynote briefings',
    'Deploy 24/7 attendee multilingual concierge across all halls',
  ];

  useEffect(() => {
    return () => {
      speechService.stopListening();
      speechService.stopSpeaking();
    };
  }, []);

  const scopedProposals = useMemo(
    () =>
      proposals.filter((p) => !selectedProjectId || p.projectId === selectedProjectId),
    [proposals, selectedProjectId]
  );

  const pendingCount = useMemo(
    () => scopedProposals.filter((p) => p.status === 'pending_approval').length,
    [scopedProposals]
  );

  const inspectedProposal: OperationalProposal | null = useMemo(
    () =>
      inspectProposalId ? proposals.find((p) => p.id === inspectProposalId) || null : null,
    [proposals, inspectProposalId]
  );

  const handleToggleListening = () => {
    if (isListening) {
      speechService.stopListening();
      setIsListening(false);
    } else {
      setErrorMessage(null);
      setIsListening(true);
      speechService.startListening({
        onStart: () => setIsListening(true),
        onResult: (transcript, isFinal) => {
          setPrompt(transcript);
          if (isFinal) {
            speechService.stopListening();
            setIsListening(false);
            void handleInterpretPrompt(transcript);
          }
        },
        onError: (err) => {
          setIsListening(false);
          setErrorMessage(`Speech recognition: ${err}. You can type instructions directly.`);
        },
        onEnd: () => setIsListening(false),
      });
    }
  };

  const handleInterpretPrompt = async (inputPrompt?: string) => {
    const textToRun = inputPrompt || prompt;
    if (!textToRun.trim()) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToRun,
          agents,
          projects,
        }),
      });

      const data = await res.json();

      if (data.success && data.plan) {
        setCurrentPlan(data.plan);
        setCreatedProject(data.createdProject || null);
        setSpeechFeedback(data.speechFeedback || '');

        if (data.speechFeedback) {
          speechService.speak(data.speechFeedback, { pitch: 1.05, rate: 1.0 });
        }
      } else {
        setErrorMessage(data.error || 'Failed to interpret workflow.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error communicating with orchestrator.';
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeployCurrentPlan = async () => {
    if (!currentPlan) return;
    await executeWorkflowPlan(currentPlan, createdProject);
    toast({
      title: 'Workflow deployed',
      description: 'Tasks routed to Operations Control Tower.',
      variant: 'success',
    });
    setCurrentPlan(null);
    setCreatedProject(null);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1
              className="text-lg font-semibold tracking-tight flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <Inbox className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Operational Voice Inbox</span>
            </h1>
            {pendingCount > 0 && (
              <Badge variant="warning" size="sm" dot>
                {pendingCount} Pending Approval
              </Badge>
            )}
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Structured intake for multilingual voice reports, audio recordings, and operational directives with conflict checks and human approval.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select
            aria-label="Filter Voice Inbox by event"
            value={selectedProjectId || ''}
            onChange={(e) => setSelectedProjectId(e.target.value ? e.target.value : null)}
            containerClassName="w-48"
          >
            <option value="">All Events ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Inbox Tabs */}
      <Tabs
        variant="underline"
        size="sm"
        className="flex-wrap sm:flex-nowrap overflow-y-hidden"
        ariaLabel="Voice Inbox views"
        value={inboxTab}
        onChange={(id) => setInboxTab(id as 'inbox' | 'history' | 'workflow')}
        items={[
          {
            id: 'inbox',
            label: 'Command Intake',
            icon: <Inbox className="h-3.5 w-3.5" />,
          },
          {
            id: 'history',
            label: 'Processing History',
            icon: <History className="h-3.5 w-3.5" />,
            badge: scopedProposals.length,
          },
          {
            id: 'workflow',
            label: 'Workflow Orchestrator',
            icon: <Workflow className="h-3.5 w-3.5" />,
          },
        ]}
      />

      {/* Tab 1: Command Intake + Recent Queue Sidebar */}
      <TabPanel id="inbox" activeValue={inboxTab}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 min-w-0">
            <VoiceIntelligencePanel />
          </div>

          {/* Right Rail: Processing Queue & Recent History */}
          <div className="xl:col-span-4 space-y-3 min-w-0">
            <Card>
              <CardHeader
                title="Processing History"
                subtitle={`${scopedProposals.length} recent command${
                  scopedProposals.length === 1 ? '' : 's'
                }`}
                icon={<History className="h-4 w-4" />}
                action={
                  scopedProposals.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setInboxTab('history')}
                    >
                      View All
                    </Button>
                  ) : undefined
                }
              />

              {scopedProposals.length === 0 ? (
                <p className="text-xs py-4 text-center" style={{ color: 'var(--text-secondary)' }}>
                  No processed commands yet. Record, upload audio, or run a sample instruction.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-0.5">
                  {scopedProposals.slice(0, 8).map((prop) => {
                    const statusVariant =
                      prop.status === 'approved'
                        ? 'success'
                        : prop.status === 'rejected'
                        ? 'danger'
                        : 'warning';
                    const statusLabel =
                      prop.status === 'approved'
                        ? 'Applied'
                        : prop.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending Approval';

                    return (
                      <div
                        key={prop.id}
                        className="rounded-[10px] p-3 space-y-2"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: `1px solid ${
                            prop.status === 'pending_approval'
                              ? 'var(--status-warning-border)'
                              : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StatusIndicator status={statusVariant} label={statusLabel} />
                          <span
                            className="text-[10px] font-mono"
                            style={{ color: 'var(--text-tertiary)' }}
                          >
                            {prop.id}
                          </span>
                        </div>

                        <p
                          className="text-xs font-medium line-clamp-2"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          &ldquo;{prop.sourceTranscript || prop.sourceInstruction}&rdquo;
                        </p>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          {prop.extractedIntent?.intentType && (
                            <Badge variant="neutral" size="sm" className="font-mono">
                              {String(prop.extractedIntent.intentType)}
                            </Badge>
                          )}

                          <div className="flex items-center gap-1.5 ml-auto">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setInspectProposalId(prop.id)}
                              rightIcon={<ChevronRight className="h-3 w-3" />}
                            >
                              Inspect
                            </Button>
                            {prop.status === 'pending_approval' &&
                              !prop.entityResolution?.ambiguous && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => {
                                    approveProposal(prop.id, 'Event Director');
                                    toast({
                                      title: 'Proposal approved',
                                      description: 'Shared event state updated.',
                                      variant: 'success',
                                    });
                                  }}
                                >
                                  Approve
                                </Button>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>
      </TabPanel>

      {/* Tab 2: Full Processing History */}
      <TabPanel id="history" activeValue={inboxTab} className="space-y-4">
        {scopedProposals.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No commands processed yet"
            description="Submit a voice recording, audio file, or text directive in Command Intake."
            action={
              <Button variant="primary" size="sm" onClick={() => setInboxTab('inbox')}>
                Go to Command Intake
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {scopedProposals.map((prop) => (
              <OperationalProposalReview
                key={prop.id}
                proposal={prop}
                isStaged={prop.status === 'pending_approval'}
                onApprove={(id) => {
                  approveProposal(id, 'Event Director');
                  toast({
                    title: 'Proposal approved',
                    description: 'Shared event state updated.',
                    variant: 'success',
                  });
                }}
                onReject={(id, reason) => {
                  rejectProposal(id, reason, 'Event Director');
                  toast({
                    title: 'Proposal rejected',
                    description: reason,
                    variant: 'warning',
                  });
                }}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            ))}
          </div>
        )}
      </TabPanel>

      {/* Tab 3: Multi-Agent Workflow Orchestrator */}
      <TabPanel id="workflow" activeValue={inboxTab} className="space-y-5">
        <Card className="space-y-5">
          <CardHeader
            title="Multi-Agent Workflow Orchestrator"
            subtitle="Generate coordinated task graphs across speaker coordination, scheduling, and stage announcements."
            icon={<Workflow className="h-4 w-4" />}
          />

          <AudioWaveform isActive={isListening || isProcessing} />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <Button
              variant={isListening ? 'danger' : 'secondary'}
              size="md"
              onClick={handleToggleListening}
              leftIcon={isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            >
              {isListening ? 'Stop Listening' : 'Dictate Workflow'}
            </Button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleInterpretPrompt();
              }}
              className="flex flex-1 flex-col sm:flex-row gap-2"
            >
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Verify keynote slides and stage welcome announcements..."
                aria-label="Workflow prompt"
                containerClassName="flex-1"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isProcessing || !prompt.trim()}
                loading={isProcessing}
                rightIcon={<CornerDownLeft className="h-3.5 w-3.5" />}
              >
                {isProcessing ? 'Processing...' : 'Orchestrate'}
              </Button>
            </form>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2 py-2.5 px-3 rounded-[8px] text-xs"
              style={{
                background: 'var(--status-warning-bg)',
                border: '1px solid var(--status-warning-border)',
                color: 'var(--status-warning)',
              }}
            >
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider block"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Suggested Workflow Directives
            </span>
            <div className="flex flex-wrap gap-1.5">
              {workflowSuggestionChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setPrompt(chip);
                    void handleInterpretPrompt(chip);
                  }}
                  className="text-left text-xs px-2.5 py-1.5 rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  &ldquo;{chip}&rdquo;
                </button>
              ))}
            </div>
          </div>
        </Card>

        {currentPlan && (
          <WorkflowPlanner
            plan={currentPlan}
            speechFeedback={speechFeedback}
            onDeploy={() => void handleDeployCurrentPlan()}
            onDiscard={() => setCurrentPlan(null)}
          />
        )}
      </TabPanel>

      {/* Proposal Inspection Drawer */}
      <Drawer
        open={Boolean(inspectedProposal)}
        onClose={() => setInspectProposalId(null)}
        widthClassName="w-full max-w-2xl"
        title={
          inspectedProposal ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span>Proposal {inspectedProposal.id}</span>
              <Badge
                variant={
                  inspectedProposal.status === 'approved'
                    ? 'success'
                    : inspectedProposal.status === 'rejected'
                    ? 'danger'
                    : 'warning'
                }
                size="sm"
              >
                {inspectedProposal.status === 'approved' ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Approved
                  </>
                ) : inspectedProposal.status === 'rejected' ? (
                  <>
                    <XCircle className="h-3 w-3" /> Rejected
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" /> Pending Approval
                  </>
                )}
              </Badge>
            </div>
          ) : undefined
        }
        description={
          inspectedProposal
            ? `Created ${new Date(inspectedProposal.createdAt).toLocaleString()}`
            : undefined
        }
      >
        {inspectedProposal && (
          <OperationalProposalReview
            proposal={inspectedProposal}
            isStaged={inspectedProposal.status === 'pending_approval'}
            onApprove={(id) => {
              approveProposal(id, 'Event Director');
              toast({
                title: 'Proposal approved',
                description: 'Shared event state updated.',
                variant: 'success',
              });
            }}
            onReject={(id, reason) => {
              rejectProposal(id, reason, 'Event Director');
              toast({
                title: 'Proposal rejected',
                description: reason,
                variant: 'warning',
              });
            }}
            onNavigateTab={(tab) => {
              setInspectProposalId(null);
              setActiveTab(tab);
            }}
          />
        )}
      </Drawer>
    </div>
  );
}
