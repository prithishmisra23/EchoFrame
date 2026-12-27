'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { Task, TaskActionPayload, TaskPriority } from '@/lib/types';
import { AutopilotBriefing } from '../dashboard/AutopilotBriefing';
import {
  getActiveTasks,
  getCriticalIncidents,
  getOpenIncidents,
  getOverdueTasks,
  getPendingApprovals,
  getUnassignedTasks,
  getVolunteerAvailability,
  isTaskOverdue,
} from '@/lib/selectors';
import { ApprovalModal } from './ApprovalModal';
import { ExecutionDetailModal } from './ExecutionDetailModal';
import { IncidentManager } from './IncidentManager';
import { VolunteerTaskBoard, VolunteersDirectory } from './VolunteerTaskBoard';
import { VendorManager } from './VendorManager';
import { OperationalProposalReview } from '../voice-command/WorkflowPlanner';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Input,
  KpiCard,
  Select,
  StatusIndicator,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Activity,
  ShieldAlert,
  Plus,
  Clock,
  AlertOctagon,
  Users,
  AlertTriangle,
  Truck,
  Sparkles,
  LayoutDashboard,
  ListChecks,
  ArrowRight,
  UserX,
  Flame,
  Inbox,
} from 'lucide-react';

type OperationsSubTab =
  | 'overview'
  | 'incidents'
  | 'tasks'
  | 'volunteers'
  | 'vendors'
  | 'proposals';

export function LiveOperations() {
  const {
    tasks,
    getVisibleProjectsForUser,
    agents,
    incidents,
    proposals,
    conflicts,
    createTask,
    approveProposal,
    rejectProposal,
    activeApprovalTask,
    setActiveApprovalTask,
    activeExecutionResult,
    setActiveExecutionResult,
    selectedProjectId,
    setSelectedProjectId,
    setActiveTab,
  } = useEchoFrame();
  const auth = useOptionalAuth();
  const projects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<OperationsSubTab>('overview');
  const [inspectingTask, setInspectingTask] = useState<Task | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const [jumpIncidentId, setJumpIncidentId] = useState<string | null>(null);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  // Selector-driven KPI metrics ONLY
  const openIncidents = useMemo(
    () => getOpenIncidents(incidents, selectedProjectId),
    [incidents, selectedProjectId]
  );
  const criticalIncidents = useMemo(
    () => getCriticalIncidents(incidents, selectedProjectId),
    [incidents, selectedProjectId]
  );
  const activeTasks = useMemo(
    () => getActiveTasks(tasks, selectedProjectId),
    [tasks, selectedProjectId]
  );
  const overdueTasks = useMemo(
    () => getOverdueTasks(tasks, selectedProjectId),
    [tasks, selectedProjectId]
  );
  const unassignedTasks = useMemo(
    () => getUnassignedTasks(tasks, selectedProjectId),
    [tasks, selectedProjectId]
  );
  const pendingApprovals = useMemo(
    () => getPendingApprovals(tasks, proposals, selectedProjectId),
    [tasks, proposals, selectedProjectId]
  );
  const volunteerStats = useMemo(
    () => getVolunteerAvailability(activeProject),
    [activeProject]
  );

  const projectProposals = useMemo(
    () => proposals.filter((p) => !selectedProjectId || p.projectId === selectedProjectId),
    [proposals, selectedProjectId]
  );

  const highPriorityIncidents = useMemo(() => {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    return [...openIncidents].sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 5);
  }, [openIncidents]);

  const urgentTasks = useMemo(() => {
    const seen = new Set<string>();
    const combined: Task[] = [];
    for (const t of [...overdueTasks, ...unassignedTasks]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    }
    return combined.slice(0, 5);
  }, [overdueTasks, unassignedTasks]);

  // New task form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAgentId, setNewTaskAgentId] = useState(agents[0]?.id || '');
  const [newTaskProjectId, setNewTaskProjectId] = useState(
    activeProject?.id || projects[0]?.id || ''
  );
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('high');
  const [newTaskActionType, setNewTaskActionType] =
    useState<TaskActionPayload['actionType']>('incident_action');
  const [newTaskHall, setNewTaskHall] = useState('');
  const [newTaskPersonId, setNewTaskPersonId] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskRequiresApproval, setNewTaskRequiresApproval] = useState(true);

  const openDispatchDialog = () => {
    setNewTaskProjectId(activeProject?.id || projects[0]?.id || '');
    setIsCreatingTask(true);
  };

  const formProject = projects.find((p) => p.id === newTaskProjectId) || activeProject;
  const formVolunteers = formProject?.volunteers || [];
  const formHalls = formProject?.halls || [];

  const handleCreateNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !formProject) return;

    const person = formVolunteers.find((v) => v.id === newTaskPersonId);

    createTask({
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim() || newTaskTitle.trim(),
      assignedAgentId: newTaskAgentId,
      projectId: formProject.id,
      projectTitle: formProject.title,
      requiresApproval: newTaskRequiresApproval,
      priority: newTaskPriority,
      hall: newTaskHall || person?.assignedHall || undefined,
      assignedPersonId: person?.id,
      assignedPersonName: person?.name,
      assignedTeam: person?.team,
      dueDate: newTaskDueDate.trim() || undefined,
      actionPayload: {
        actionType: newTaskActionType,
        recipient: person?.name || 'Operations Team',
        messageContent: newTaskDesc.trim() || newTaskTitle.trim(),
      },
    });

    toast({
      title: 'Operational task dispatched',
      description: `"${newTaskTitle.trim()}" created for ${formProject.title}.`,
      variant: 'success',
    });

    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDueDate('');
    setNewTaskPersonId('');
    setNewTaskHall('');
    setIsCreatingTask(false);
  };

  const tabItems = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="h-3.5 w-3.5" />,
    },
    {
      id: 'incidents',
      label: 'Incidents',
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
      badge: openIncidents.length,
    },
    {
      id: 'tasks',
      label: 'Tasks',
      icon: <ListChecks className="h-3.5 w-3.5" />,
      badge: activeTasks.length,
    },
    {
      id: 'volunteers',
      label: 'Volunteers',
      icon: <Users className="h-3.5 w-3.5" />,
      badge: selectedProjectId ? volunteerStats.total : undefined,
    },
    {
      id: 'vendors',
      label: 'Vendors',
      icon: <Truck className="h-3.5 w-3.5" />,
      badge: selectedProjectId ? activeProject?.vendors?.length || 0 : undefined,
    },
    {
      id: 'proposals',
      label: 'Proposals & Conflicts',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      badge: pendingApprovals.proposals.length + conflicts.length,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Control Tower Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1
              className="text-lg font-semibold tracking-tight flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <Activity className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Operations Control Tower</span>
            </h1>
            {conflicts.length > 0 && (
              <Badge variant="warning" size="sm" dot>
                {conflicts.length} Conflict{conflicts.length > 1 ? 's' : ''}
              </Badge>
            )}
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Live incident triage, task assignments, volunteer coverage, vendor deliveries, and human approval gates.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select
            aria-label="Filter operations by event"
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

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setActiveTab('voice-inbox')}
            leftIcon={<Inbox className="h-3.5 w-3.5" />}
          >
            Voice Inbox
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={openDispatchDialog}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Dispatch Task
          </Button>
        </div>
      </div>

      {/* Top Summary Bar: 6 Compact KpiCards via selectors.ts ONLY */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Open Incidents"
          value={openIncidents.length}
          status={openIncidents.length > 0 ? 'warning' : 'success'}
          icon={<AlertTriangle className="h-4 w-4" />}
          subtitle={openIncidents.length === 0 ? 'All clear' : 'Unresolved'}
          onClick={() => setSubTab('incidents')}
        />
        <KpiCard
          label="Critical Incidents"
          value={criticalIncidents.length}
          status={criticalIncidents.length > 0 ? 'danger' : 'neutral'}
          icon={<Flame className="h-4 w-4" />}
          subtitle={criticalIncidents.length > 0 ? 'Immediate triage' : 'None critical'}
          onClick={() => setSubTab('incidents')}
        />
        <KpiCard
          label="Active Tasks"
          value={activeTasks.length}
          status="info"
          icon={<ListChecks className="h-4 w-4" />}
          subtitle="In flight"
          onClick={() => setSubTab('tasks')}
        />
        <KpiCard
          label="Overdue Tasks"
          value={overdueTasks.length}
          status={overdueTasks.length > 0 ? 'danger' : 'success'}
          icon={<Clock className="h-4 w-4" />}
          subtitle={overdueTasks.length > 0 ? 'Past deadline' : 'On schedule'}
          onClick={() => setSubTab('tasks')}
        />
        <KpiCard
          label="Unassigned Tasks"
          value={unassignedTasks.length}
          status={unassignedTasks.length > 0 ? 'warning' : 'neutral'}
          icon={<UserX className="h-4 w-4" />}
          subtitle="Needs owner"
          onClick={() => setSubTab('tasks')}
        />
        <KpiCard
          label="Pending Approvals"
          value={pendingApprovals.total}
          status={pendingApprovals.total > 0 ? 'warning' : 'success'}
          icon={<ShieldAlert className="h-4 w-4" />}
          subtitle={`${pendingApprovals.tasks.length} tasks • ${pendingApprovals.proposals.length} proposals`}
          onClick={() => setSubTab('proposals')}
        />
      </div>

      {/* 6 Clean Tabs */}
      <Tabs
        items={tabItems}
        value={subTab}
        onChange={(id) => setSubTab(id as OperationsSubTab)}
        variant="underline"
        ariaLabel="Operations Control Tower sections"
      />

      {/* Tab 1: Overview */}
      <TabPanel id="overview" activeValue={subTab} className="space-y-4">
        <AutopilotBriefing project={activeProject} onNavigateTab={setActiveTab} compact />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* High-Priority Incidents */}
          <Card>
            <CardHeader
              title="High-Priority Incidents"
              subtitle={`${openIncidents.length} open • ${criticalIncidents.length} critical`}
              icon={<AlertTriangle className="h-4 w-4" />}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSubTab('incidents')}
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  All Incidents
                </Button>
              }
            />
            {highPriorityIncidents.length === 0 ? (
              <p className="text-xs py-4 text-center" style={{ color: 'var(--text-secondary)' }}>
                No open incidents. Operations running smoothly.
              </p>
            ) : (
              <div className="space-y-2.5">
                {highPriorityIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      setJumpIncidentId(inc.id);
                      setSubTab('incidents');
                    }}
                    className="w-full text-left rounded-[8px] p-3 transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge
                        variant={
                          inc.severity === 'critical'
                            ? 'danger'
                            : inc.severity === 'high'
                            ? 'warning'
                            : 'info'
                        }
                        size="sm"
                        dot
                      >
                        {inc.severity.toUpperCase()}
                      </Badge>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                        {inc.status}
                      </span>
                    </div>
                    <div
                      className="text-xs font-semibold line-clamp-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {inc.title}
                    </div>
                    <div
                      className="text-[11px] mt-1 flex items-center justify-between gap-2"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span className="truncate">{inc.location}</span>
                      <span className="shrink-0">{inc.responsiblePersonName || 'Unassigned'}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {/* Overdue & Unassigned Tasks */}
          <Card>
            <CardHeader
              title="Overdue & Unassigned Tasks"
              subtitle={`${overdueTasks.length} overdue • ${unassignedTasks.length} unassigned`}
              icon={<Clock className="h-4 w-4" />}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSubTab('tasks')}
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  Task Board
                </Button>
              }
            />
            {urgentTasks.length === 0 ? (
              <p className="text-xs py-4 text-center" style={{ color: 'var(--text-secondary)' }}>
                All active tasks are assigned and on schedule.
              </p>
            ) : (
              <div className="space-y-2.5">
                {urgentTasks.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const unassigned = !task.assignedPersonId && !task.assignedPersonName;

                  return (
                    <div
                      key={task.id}
                      className="rounded-[8px] p-3 space-y-2"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {overdue && (
                            <Badge variant="danger" size="sm">
                              Overdue
                            </Badge>
                          )}
                          {unassigned && (
                            <Badge variant="warning" size="sm">
                              Unassigned
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                          {task.dueDate || 'No ETA'}
                        </span>
                      </div>
                      <div
                        className="text-xs font-semibold line-clamp-1"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {task.title}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {task.hall || task.assignedTeam || task.projectTitle}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSubTab('tasks')}
                        >
                          Assign / Act
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Pending Approvals & Proposals */}
          <Card>
            <CardHeader
              title="Pending Approvals"
              subtitle={`${pendingApprovals.tasks.length} task gates • ${pendingApprovals.proposals.length} proposals`}
              icon={<ShieldAlert className="h-4 w-4" />}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSubTab('proposals')}
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  Review Queue
                </Button>
              }
            />
            {pendingApprovals.total === 0 ? (
              <div className="py-4 text-center space-y-2">
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  No pending human approval gates.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('voice-inbox')}
                >
                  Open Voice Inbox
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingApprovals.proposals.slice(0, 3).map((prop) => (
                  <div
                    key={prop.id}
                    className="rounded-[8px] p-3 space-y-2"
                    style={{
                      background: 'var(--status-warning-bg)',
                      border: '1px solid var(--status-warning-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="warning" size="sm">
                        Proposal
                      </Badge>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                        {prop.id}
                      </span>
                    </div>
                    <p
                      className="text-xs font-medium line-clamp-2"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      &ldquo;{prop.sourceTranscript || prop.sourceInstruction}&rdquo;
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSubTab('proposals')}
                      >
                        Inspect
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={prop.entityResolution?.ambiguous}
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
                    </div>
                  </div>
                ))}

                {pendingApprovals.tasks.slice(0, 3).map((task) => (
                  <div
                    key={task.id}
                    className="rounded-[8px] p-3 space-y-2"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="info" size="sm">
                        Task Gate
                      </Badge>
                      <Badge variant="neutral" size="sm" className="uppercase">
                        {task.priority}
                      </Badge>
                    </div>
                    <div
                      className="text-xs font-semibold line-clamp-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {task.title}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {task.hall || task.projectTitle}
                      </span>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setActiveApprovalTask(task)}
                      >
                        Review
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </TabPanel>

      {/* Tab 2: Incidents */}
      <TabPanel id="incidents" activeValue={subTab}>
        <IncidentManager
          externalIncidentId={jumpIncidentId}
          onClearExternalIncident={() => setJumpIncidentId(null)}
        />
      </TabPanel>

      {/* Tab 3: Tasks (List view default + Kanban toggle) */}
      <TabPanel id="tasks" activeValue={subTab}>
        <VolunteerTaskBoard
          onReviewApproval={(t) => setActiveApprovalTask(t)}
          onInspectExecution={(t) => setInspectingTask(t)}
        />
      </TabPanel>

      {/* Tab 4: Volunteers */}
      <TabPanel id="volunteers" activeValue={subTab}>
        <VolunteersDirectory />
      </TabPanel>

      {/* Tab 5: Vendors */}
      <TabPanel id="vendors" activeValue={subTab}>
        <VendorManager />
      </TabPanel>

      {/* Tab 6: Proposals & Conflicts */}
      <TabPanel id="proposals" activeValue={subTab} className="space-y-6">
        {/* Live Conflict Engine */}
        <Card className="space-y-3">
          <CardHeader
            title={`Live Conflict Engine (${conflicts.length})`}
            subtitle="Checks speaker overlaps, hall collisions, missing volunteers, vendor blockers & task dependencies"
            icon={<AlertOctagon className="h-4 w-4" />}
          />

          {conflicts.length === 0 ? (
            <StatusIndicator
              status="success"
              label="All active sessions, halls, volunteers, and task dependencies are conflict-free."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="rounded-[10px] p-3.5 space-y-1.5"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: `1px solid ${
                      conflict.severity === 'critical'
                        ? 'var(--status-danger-border)'
                        : 'var(--status-warning-border)'
                    }`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {conflict.title}
                    </span>
                    <Badge
                      variant={conflict.severity === 'critical' ? 'danger' : 'warning'}
                      size="sm"
                      className="uppercase"
                    >
                      {conflict.severity}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {conflict.description}
                  </p>
                  {conflict.suggestedFix && (
                    <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                      Suggested Fix: {conflict.suggestedFix}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Staged Operational Proposals Queue */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              className="text-sm font-semibold flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>Operational Proposals Queue ({projectProposals.length})</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setActiveTab('voice-inbox')}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Open Voice Inbox
            </Button>
          </div>

          {projectProposals.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="No operational proposals staged"
              description="Use the Voice Inbox or Incident Voice Reporting to analyze an instruction and stage a proposal."
              action={
                <Button variant="primary" size="sm" onClick={() => setActiveTab('voice-inbox')}>
                  Open Voice Inbox
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {projectProposals.map((prop) => (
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
        </div>
      </TabPanel>

      {/* Approval Modal */}
      {activeApprovalTask && (
        <ApprovalModal task={activeApprovalTask} onClose={() => setActiveApprovalTask(null)} />
      )}

      {/* Execution Detail Modal */}
      {(inspectingTask || activeExecutionResult) && (
        <ExecutionDetailModal
          task={inspectingTask}
          execution={activeExecutionResult}
          onClose={() => {
            setInspectingTask(null);
            setActiveExecutionResult(null);
          }}
        />
      )}

      {/* Dispatch New Task Dialog */}
      <Dialog
        open={isCreatingTask}
        onClose={() => setIsCreatingTask(false)}
        title="Dispatch Operational Task"
        description="Assign an operational task to an AI agent and on-ground volunteer with an optional supervisor approval gate."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setIsCreatingTask(false)}>
              Cancel
            </Button>
            <Button type="submit" form="dispatch-task-form" variant="primary" size="sm">
              Dispatch Task
            </Button>
          </>
        }
      >
        <form id="dispatch-task-form" onSubmit={handleCreateNewTask} className="space-y-3.5">
          <Input
            label="Task Title"
            required
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="e.g. Coordinate Hall B projector splitter replacement..."
          />

          <Textarea
            label="Operational Instructions / Action Details"
            rows={3}
            value={newTaskDesc}
            onChange={(e) => setNewTaskDesc(e.target.value)}
            placeholder="Describe what the agent or volunteer should execute..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Assign Agent"
              value={newTaskAgentId}
              onChange={(e) => setNewTaskAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.avatar} {a.name}
                </option>
              ))}
            </Select>

            <Select
              label="Target Event"
              value={newTaskProjectId}
              onChange={(e) => {
                setNewTaskProjectId(e.target.value);
                setNewTaskPersonId('');
                setNewTaskHall('');
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>

            <Select
              label="Action Type"
              value={newTaskActionType}
              onChange={(e) =>
                setNewTaskActionType(e.target.value as TaskActionPayload['actionType'])
              }
            >
              <option value="incident_action">Incident Action</option>
              <option value="schedule_shift">Schedule Shift</option>
              <option value="stage_announcement">Stage Announcement</option>
              <option value="notification_prep">Notification Prep</option>
              <option value="database_update">Database Update</option>
            </Select>

            <Select
              label="Priority"
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>

            <Select
              label="Assign Volunteer (Optional)"
              value={newTaskPersonId}
              onChange={(e) => setNewTaskPersonId(e.target.value)}
            >
              <option value="">Agent / Team Pool</option>
              {formVolunteers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.team})
                </option>
              ))}
            </Select>

            <Select
              label="Hall / Location"
              value={newTaskHall}
              onChange={(e) => setNewTaskHall(e.target.value)}
            >
              <option value="">General Venue</option>
              {formHalls.map((h) => (
                <option key={h.id} value={h.name}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Due Date / ETA (Optional)"
            value={newTaskDueDate}
            onChange={(e) => setNewTaskDueDate(e.target.value)}
            placeholder="e.g. 2026-12-27 14:00 or Day 1 • 02:00 PM"
          />

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="reqApproval"
              checked={newTaskRequiresApproval}
              onChange={(e) => setNewTaskRequiresApproval(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <label
              htmlFor="reqApproval"
              className="text-xs cursor-pointer font-medium"
              style={{ color: 'var(--text-primary)' }}
            >
              Require Human Supervisor Approval before execution
            </label>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
