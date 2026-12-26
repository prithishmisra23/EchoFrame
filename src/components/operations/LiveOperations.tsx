'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Task, TaskActionPayload, TaskPriority, TaskStatus } from '@/lib/types';
import { TaskItemCard } from './TaskItemCard';
import { ApprovalModal } from './ApprovalModal';
import { ExecutionDetailModal } from './ExecutionDetailModal';
import { IncidentManager } from './IncidentManager';
import { VolunteerTaskBoard } from './VolunteerTaskBoard';
import { VendorManager } from './VendorManager';
import { OperationalProposalReview } from '../voice-command/WorkflowPlanner';
import {
  Activity,
  ShieldAlert,
  Plus,
  CheckCircle2,
  Clock,
  AlertOctagon,
  X,
  Kanban,
  Users,
  AlertTriangle,
  Truck,
  Sparkles,
} from 'lucide-react';

type OperationsSubTab = 'kanban' | 'volunteers' | 'incidents' | 'vendors' | 'proposals';

export function LiveOperations() {
  const {
    tasks,
    projects,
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

  const [subTab, setSubTab] = useState<OperationsSubTab>('kanban');
  const [filterDomain, setFilterDomain] = useState<'all' | 'event' | 'podcast'>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [inspectingTask, setInspectingTask] = useState<Task | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const volunteers = activeProject?.volunteers || [];
  const halls = activeProject?.halls || [];

  // New task form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAgentId, setNewTaskAgentId] = useState(agents[0]?.id || '');
  const [newTaskProjectId, setNewTaskProjectId] = useState(activeProject?.id || projects[0]?.id || '');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('high');
  const [newTaskActionType, setNewTaskActionType] =
    useState<TaskActionPayload['actionType']>('incident_action');
  const [newTaskHall, setNewTaskHall] = useState('');
  const [newTaskPersonId, setNewTaskPersonId] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskRequiresApproval, setNewTaskRequiresApproval] = useState(true);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (selectedProjectId && task.projectId !== selectedProjectId) return false;
      const project = projects.find((p) => p.id === task.projectId);
      if (filterDomain !== 'all' && project && project.type !== filterDomain) return false;
      if (filterPriority !== 'all' && task.priority !== filterPriority) return false;
      return true;
    });
  }, [tasks, projects, selectedProjectId, filterDomain, filterPriority]);

  const openIncidentsCount = useMemo(
    () =>
      incidents.filter(
        (inc) =>
          (!selectedProjectId || inc.projectId === selectedProjectId) &&
          inc.status !== 'RESOLVED' &&
          inc.status !== 'VERIFIED'
      ).length,
    [incidents, selectedProjectId]
  );

  const pendingProposalsCount = useMemo(
    () =>
      proposals.filter(
        (p) =>
          (!selectedProjectId || p.projectId === selectedProjectId) &&
          p.status === 'pending_approval'
      ).length,
    [proposals, selectedProjectId]
  );

  const projectProposals = useMemo(
    () => proposals.filter((p) => !selectedProjectId || p.projectId === selectedProjectId),
    [proposals, selectedProjectId]
  );

  const columns: { id: TaskStatus; label: string; icon: any; color: string }[] = [
    { id: 'backlog', label: 'Queued', icon: Clock, color: 'text-zinc-400' },
    { id: 'in_progress', label: 'In Progress', icon: Activity, color: 'var(--accent)' },
    { id: 'awaiting_approval', label: 'Awaiting Approval', icon: ShieldAlert, color: 'var(--status-warning)' },
    { id: 'completed', label: 'Completed', icon: CheckCircle2, color: 'var(--accent)' },
    { id: 'failed', label: 'Failed / Rejected', icon: AlertOctagon, color: 'var(--status-error)' },
  ];

  const handleCreateNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    const person = volunteers.find((v) => v.id === newTaskPersonId);

    createTask({
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim() || newTaskTitle.trim(),
      assignedAgentId: newTaskAgentId,
      projectId: newTaskProjectId || activeProject?.id,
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

    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDueDate('');
    setNewTaskPersonId('');
    setIsCreatingTask(false);
  };

  const subTabs: {
    id: OperationsSubTab;
    label: string;
    icon: any;
    count?: number;
    alert?: boolean;
  }[] = [
    { id: 'kanban', label: 'Kanban Board', icon: Kanban, count: filteredTasks.length },
    { id: 'volunteers', label: 'Tasks & Volunteers', icon: Users, count: volunteers.length },
    { id: 'incidents', label: 'Incidents', icon: AlertTriangle, count: openIncidentsCount, alert: openIncidentsCount > 0 },
    { id: 'vendors', label: 'Vendors', icon: Truck, count: activeProject?.vendors?.length || 0 },
    {
      id: 'proposals',
      label: 'Proposals & Conflicts',
      icon: Sparkles,
      count: pendingProposalsCount + conflicts.length,
      alert: pendingProposalsCount > 0 || conflicts.some((c) => c.severity === 'critical'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-display flex items-center gap-2" style={{ fontSize: '1.25rem' }}>
              <Activity className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Event Operations Mode</span>
            </h1>
            <span className="badge badge-accent">{filteredTasks.length} Tasks</span>
            {conflicts.length > 0 && (
              <span className="badge badge-warning">
                {conflicts.length} Conflict{conflicts.length > 1 ? 's' : ''} Detected
              </span>
            )}
          </div>
          <p className="text-body mt-1">
            Live command hub for multi-agent execution, incident lifecycle, volunteer &amp; vendor ops, and conflict-checked proposals.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedProjectId || ''}
            onChange={(e) => setSelectedProjectId(e.target.value ? e.target.value : null)}
            className="input-field text-xs w-auto"
            style={{ padding: '6px 10px', height: '34px', borderRadius: 'var(--radius-md)' }}
          >
            <option value="">All Projects ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button
            onClick={() => setIsCreatingTask(true)}
            className="btn-primary flex items-center gap-2"
            style={{ padding: '8px 16px', fontSize: '12px' }}
          >
            <Plus className="h-4 w-4" />
            <span>Dispatch Task</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div
        className="flex items-center gap-1.5 p-1.5 rounded-xl overflow-x-auto"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap"
              style={{
                background: isActive ? 'var(--accent-subtle)' : 'transparent',
                color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                border: isActive ? '1px solid var(--accent-border)' : '1px solid transparent',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`badge ${
                    tab.alert ? 'badge-warning' : isActive ? 'badge-accent' : 'badge-neutral'
                  }`}
                  style={{ fontSize: '10px', padding: '1px 6px' }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Kanban Board */}
      {subTab === 'kanban' && (
        <div className="space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <div
                className="flex items-center gap-1 p-0.5 rounded-md"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {(['all', 'event', 'podcast'] as const).map((dom) => (
                  <button
                    key={dom}
                    onClick={() => setFilterDomain(dom)}
                    className="px-2.5 py-1 rounded text-xs font-medium transition-colors capitalize"
                    style={{
                      background: filterDomain === dom ? 'var(--bg-surface-2)' : 'transparent',
                      color: filterDomain === dom ? 'var(--text-primary)' : 'var(--text-tertiary)',
                      border:
                        filterDomain === dom
                          ? '1px solid var(--border-strong)'
                          : '1px solid transparent',
                    }}
                  >
                    {dom === 'all' ? 'All Domains' : `${dom}s`}
                  </button>
                ))}
              </div>

              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                className="input-field text-xs w-auto"
                style={{ padding: '5px 10px', height: '32px', borderRadius: 'var(--radius-md)' }}
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            {selectedProjectId && (
              <button
                onClick={() => setSelectedProjectId(null)}
                className="text-caption hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Clear project filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5 items-start">
            {columns.map((col) => {
              const ColIcon = col.icon;
              const colTasks = filteredTasks.filter((t) => t.status === col.id);
              const isApprovalCol = col.id === 'awaiting_approval';

              return (
                <div
                  key={col.id}
                  className="flex flex-col rounded-lg p-3 transition-all min-h-[460px]"
                  style={{
                    background: isApprovalCol ? 'rgba(245, 158, 11, 0.03)' : 'var(--bg-surface-0)',
                    border: `1px solid ${
                      isApprovalCol ? 'rgba(245, 158, 11, 0.25)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div
                    className="flex items-center justify-between pb-2.5 mb-2.5"
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-1.5">
                      <ColIcon className="h-3.5 w-3.5" style={{ color: col.color }} />
                      <span className="text-caption font-medium text-white">{col.label}</span>
                    </div>
                    <span
                      className={`badge ${
                        isApprovalCol && colTasks.length > 0 ? 'badge-warning' : 'badge-neutral'
                      }`}
                      style={{ fontSize: '10px', padding: '1px 6px' }}
                    >
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[640px] pr-0.5">
                    {colTasks.length === 0 ? (
                      <div className="py-12 text-center text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        No tasks in this lane
                      </div>
                    ) : (
                      colTasks.map((task) => (
                        <TaskItemCard
                          key={task.id}
                          task={task}
                          onReviewApproval={(t) => setActiveApprovalTask(t)}
                          onInspectExecution={(t) => setInspectingTask(t)}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Tasks & Volunteers */}
      {subTab === 'volunteers' && (
        <VolunteerTaskBoard
          onReviewApproval={(t) => setActiveApprovalTask(t)}
          onInspectExecution={(t) => setInspectingTask(t)}
        />
      )}

      {/* Sub-tab 3: Incident Management */}
      {subTab === 'incidents' && <IncidentManager />}

      {/* Sub-tab 4: Vendor Management */}
      {subTab === 'vendors' && <VendorManager />}

      {/* Sub-tab 5: Proposals & Conflicts */}
      {subTab === 'proposals' && (
        <div className="space-y-6">
          {/* Active Detected Conflicts */}
          <div
            className="rounded-xl p-5 space-y-3"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <AlertOctagon
                  className="h-4 w-4"
                  style={{ color: conflicts.length > 0 ? '#f87171' : 'var(--accent)' }}
                />
                <span>Live Conflict Engine ({conflicts.length})</span>
              </h2>
              <span className="text-[11px] text-zinc-400">
                Continuously checks speaker overlaps, hall collisions, missing volunteers, vendor blockers &amp; task dependencies
              </span>
            </div>

            {conflicts.length === 0 ? (
              <p className="text-xs text-emerald-400 flex items-center gap-2 py-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>All active sessions, halls, volunteers, and task dependencies are conflict-free.</span>
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="rounded-lg p-3.5 space-y-1.5"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: `1px solid ${
                        conflict.severity === 'critical'
                          ? 'rgba(239, 68, 68, 0.35)'
                          : 'rgba(245, 158, 11, 0.3)'
                      }`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{conflict.title}</span>
                      <span
                        className={`badge ${
                          conflict.severity === 'critical' ? 'badge-error' : 'badge-warning'
                        } uppercase`}
                        style={{ fontSize: '9px' }}
                      >
                        {conflict.severity}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-300">{conflict.description}</p>
                    {conflict.suggestedFix && (
                      <p className="text-[11px]" style={{ color: 'var(--accent)' }}>
                        Suggested Fix: {conflict.suggestedFix}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Staged Operational Proposals Queue */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>Operational Proposals Queue ({projectProposals.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('command')}
                className="btn-secondary text-xs py-1 px-3"
              >
                Open Voice Command Center →
              </button>
            </div>

            {projectProposals.length === 0 ? (
              <div className="surface-1 rounded-xl p-8 text-center text-xs text-zinc-400">
                No operational proposals staged yet. Use Voice Command Center or Incident Voice Reporting to analyze an instruction and stage a proposal.
              </div>
            ) : (
              <div className="space-y-4">
                {projectProposals.map((prop) => (
                  <OperationalProposalReview
                    key={prop.id}
                    proposal={prop}
                    isStaged={prop.status === 'pending_approval'}
                    onApprove={(id) => approveProposal(id, 'Event Director')}
                    onReject={(id, reason) => rejectProposal(id, reason, 'Event Director')}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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

      {/* Dispatch New Task Modal */}
      {isCreatingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="relative w-full max-w-lg rounded-xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <button
              onClick={() => setIsCreatingTask(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-subheading" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              Dispatch Operational Task
            </h3>
            <p className="text-body mt-1 mb-4">
              Assign an operational task to an AI agent and on-ground volunteer with optional supervisor approval gate.
            </p>

            <form onSubmit={handleCreateNewTask} className="space-y-3.5">
              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g. Coordinate Hall B projector splitter replacement..."
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Operational Instructions / Action Details
                </label>
                <textarea
                  rows={3}
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  placeholder="Describe what the agent or volunteer should execute..."
                  className="input-field w-full text-xs resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Assign Agent
                  </label>
                  <select
                    value={newTaskAgentId}
                    onChange={(e) => setNewTaskAgentId(e.target.value)}
                    className="input-field w-full text-xs"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.avatar} {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Target Project
                  </label>
                  <select
                    value={newTaskProjectId}
                    onChange={(e) => setNewTaskProjectId(e.target.value)}
                    className="input-field w-full text-xs"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Action Type
                  </label>
                  <select
                    value={newTaskActionType}
                    onChange={(e) =>
                      setNewTaskActionType(e.target.value as TaskActionPayload['actionType'])
                    }
                    className="input-field w-full text-xs"
                  >
                    <option value="incident_action">Incident Action</option>
                    <option value="schedule_shift">Schedule Shift</option>
                    <option value="stage_announcement">Stage Announcement</option>
                    <option value="notification_prep">Notification Prep</option>
                    <option value="database_update">Database Update</option>
                  </select>
                </div>

                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Priority
                  </label>
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                    className="input-field w-full text-xs"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Assign Volunteer (Optional)
                  </label>
                  <select
                    value={newTaskPersonId}
                    onChange={(e) => setNewTaskPersonId(e.target.value)}
                    className="input-field w-full text-xs"
                  >
                    <option value="">Agent / Team Pool</option>
                    {volunteers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.team})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Hall / Location
                  </label>
                  <select
                    value={newTaskHall}
                    onChange={(e) => setNewTaskHall(e.target.value)}
                    className="input-field w-full text-xs"
                  >
                    <option value="">General Venue</option>
                    {halls.map((h) => (
                      <option key={h.id} value={h.name}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Due Date / ETA (Optional)
                </label>
                <input
                  type="text"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                  placeholder="e.g. Day 1 • 02:00 PM"
                  className="input-field w-full text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="reqApproval"
                  checked={newTaskRequiresApproval}
                  onChange={(e) => setNewTaskRequiresApproval(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
                <label htmlFor="reqApproval" className="text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                  Require Human Supervisor Approval before execution
                </label>
              </div>

              <div
                className="flex justify-end gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setIsCreatingTask(false)}
                  className="btn-secondary"
                  style={{ padding: '6px 14px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ padding: '7px 18px', fontSize: '12px' }}
                >
                  Dispatch Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
