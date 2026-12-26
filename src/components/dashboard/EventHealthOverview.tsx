'use client';

import React, { useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Task } from '@/lib/types';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  HeartPulse,
  Mic2,
  Radio,
  ShieldAlert,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';

function isTaskOverdue(task: Task): boolean {
  if (task.status === 'completed') return false;
  if (!task.dueDate) return false;
  const lower = task.dueDate.toLowerCase();
  if (lower.includes('overdue')) return true;
  // ISO or standard date strings (avoid matching relative strings like "Day 1 • 02:00 PM")
  if (/^\d{4}-\d{2}-\d{2}/.test(task.dueDate)) {
    const parsed = Date.parse(task.dueDate);
    return !Number.isNaN(parsed) && parsed < Date.now();
  }
  return false;
}

export function EventHealthOverview() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    tasks,
    incidents,
    proposals,
    conflicts,
    announcements,
    setActiveTab,
    setActiveApprovalTask,
  } = useEchoFrame();

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0],
    [projects, selectedProjectId]
  );

  const projectTasks = useMemo(
    () => (activeProject ? tasks.filter((t) => t.projectId === activeProject.id) : tasks),
    [tasks, activeProject]
  );

  const projectIncidents = useMemo(
    () => (activeProject ? incidents.filter((i) => i.projectId === activeProject.id) : incidents),
    [incidents, activeProject]
  );

  const projectProposals = useMemo(
    () => (activeProject ? proposals.filter((p) => p.projectId === activeProject.id) : proposals),
    [proposals, activeProject]
  );

  const projectAnnouncements = useMemo(
    () => (activeProject ? announcements.filter((a) => a.projectId === activeProject.id) : announcements),
    [announcements, activeProject]
  );

  const openIncidents = useMemo(
    () => projectIncidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'VERIFIED'),
    [projectIncidents]
  );

  const criticalOpenIncidents = openIncidents.filter((i) => i.severity === 'critical');
  const highOpenIncidents = openIncidents.filter((i) => i.severity === 'high');
  const mediumLowOpenIncidents = openIncidents.filter(
    (i) => i.severity === 'medium' || i.severity === 'low'
  );

  const pendingApprovalTasks = projectTasks.filter((t) => t.status === 'awaiting_approval');
  const pendingProposals = projectProposals.filter((p) => p.status === 'pending_approval');
  const pendingTasks = projectTasks.filter((t) => t.status !== 'completed');
  const overdueTasks = projectTasks.filter(isTaskOverdue);
  const failedTasks = projectTasks.filter((t) => t.status === 'failed');

  const agenda = useMemo(() => activeProject?.agenda || [], [activeProject]);
  const liveSessions = agenda.filter((s) => s.status === 'live');
  const upcomingSessions = agenda.filter((s) => s.status === 'upcoming' || s.status === 'delayed');

  const volunteers = useMemo(() => activeProject?.volunteers || [], [activeProject]);
  const volAvailable = volunteers.filter((v) => v.availability === 'available').length;
  const volBusy = volunteers.filter((v) => v.availability === 'busy').length;
  const volOffDuty = volunteers.filter((v) => v.availability === 'off_duty').length;

  const vendors = useMemo(() => activeProject?.vendors || [], [activeProject]);
  const vendorDelivered = vendors.filter((v) => v.deliveryStatus === 'delivered').length;
  const vendorInProgress = vendors.filter(
    (v) => v.deliveryStatus === 'scheduled' || v.deliveryStatus === 'in_transit'
  ).length;
  const vendorDelayed = vendors.filter((v) => v.deliveryStatus === 'delayed').length;
  const vendorIssue = vendors.filter((v) => v.deliveryStatus === 'issue').length;

  const speakers = useMemo(() => activeProject?.speakers || [], [activeProject]);
  const spkConfirmed = speakers.filter((s) => s.status === 'confirmed').length;
  const spkDelayed = speakers.filter((s) => s.status === 'delayed').length;
  const spkPending = speakers.filter((s) => s.status === 'pending').length;
  const spkUnavailable = speakers.filter(
    (s) => s.status === 'unavailable' || s.status === 'declined'
  ).length;

  const hallsWithIssues = (activeProject?.halls || []).filter((h) => h.status === 'issue').length;

  // Compute deterministic Overall Event Health Score (0 - 100)
  const criticalConflicts = conflicts.filter((c) => c.severity === 'critical').length;
  const warningConflicts = conflicts.filter((c) => c.severity === 'warning').length;

  const penalty =
    criticalOpenIncidents.length * 18 +
    highOpenIncidents.length * 10 +
    mediumLowOpenIncidents.length * 4 +
    criticalConflicts * 12 +
    warningConflicts * 6 +
    overdueTasks.length * 7 +
    failedTasks.length * 8 +
    spkUnavailable * 10 +
    spkDelayed * 5 +
    vendorIssue * 10 +
    vendorDelayed * 5 +
    hallsWithIssues * 10;

  const healthScore = Math.max(0, Math.min(100, 100 - penalty));
  const healthLabel =
    healthScore >= 85 ? 'Healthy' : healthScore >= 60 ? 'Attention Needed' : 'Critical Risk';
  const healthColor =
    healthScore >= 85 ? 'var(--accent)' : healthScore >= 60 ? '#fbbf24' : '#f87171';

  const incidentByStatus = {
    REPORTED: projectIncidents.filter((i) => i.status === 'REPORTED').length,
    TRIAGED: projectIncidents.filter((i) => i.status === 'TRIAGED').length,
    ASSIGNED: projectIncidents.filter((i) => i.status === 'ASSIGNED').length,
    IN_PROGRESS: projectIncidents.filter((i) => i.status === 'IN_PROGRESS').length,
    RESOLVED: projectIncidents.filter((i) => i.status === 'RESOLVED').length,
    VERIFIED: projectIncidents.filter((i) => i.status === 'VERIFIED').length,
  };

  if (!activeProject) return null;

  return (
    <div className="space-y-4">
      {/* Top Event Health Banner */}
      <div
        className="surface-card p-5"
        style={{
          border: `1px solid ${
            healthScore >= 85
              ? 'var(--accent-border)'
              : healthScore >= 60
              ? 'rgba(245, 158, 11, 0.28)'
              : 'rgba(239, 68, 68, 0.3)'
          }`,
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-accent uppercase font-mono" style={{ fontSize: '9px' }}>
                Live Event Health
              </span>
              <span className="badge badge-neutral uppercase font-mono" style={{ fontSize: '9px' }}>
                Status: {activeProject.status}
              </span>
              <select
                value={activeProject.id}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                aria-label="Select event on dashboard"
                className="rounded-md px-2 py-0.5 text-xs font-medium text-zinc-200 focus:outline-none"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-default)',
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-zinc-900 text-zinc-100">
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <h2 className="text-heading">{activeProject.title}</h2>
              <span className="text-caption font-mono">
                {activeProject.date} • {activeProject.locationOrPlatform}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="badge badge-neutral">
                {liveSessions.length} Live Session{liveSessions.length !== 1 ? 's' : ''}
              </span>
              <span className="badge badge-neutral">
                {upcomingSessions.length} Upcoming
              </span>
              <span className={`badge ${openIncidents.length > 0 ? 'badge-error' : 'badge-accent'}`}>
                {openIncidents.length} Open Incident{openIncidents.length !== 1 ? 's' : ''}
              </span>
              <span className={`badge ${conflicts.length > 0 ? 'badge-warning' : 'badge-accent'}`}>
                {conflicts.length} Conflict{conflicts.length !== 1 ? 's' : ''}
              </span>
              <span className="badge badge-neutral">
                {projectAnnouncements.filter((a) => a.status === 'draft').length} Draft PA Broadcasts
              </span>
            </div>
          </div>

          {/* Health Score Gauge */}
          <div
            className="flex items-center gap-4 rounded-xl p-3.5 min-w-[260px]"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div
              className="flex h-14 w-14 flex-shrink-0 flex-col items-center justify-center rounded-xl border"
              style={{
                borderColor: healthColor,
                background: 'var(--bg-surface-2)',
              }}
            >
              <span className="text-lg font-extrabold leading-none" style={{ color: healthColor }}>
                {healthScore}
              </span>
              <span className="text-[9px] text-zinc-400 mt-0.5">/ 100</span>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: healthColor }}>
                  <HeartPulse className="h-3.5 w-3.5" />
                  {healthLabel}
                </span>
                <span className="text-[10px] font-mono text-zinc-500">
                  -{penalty} pts
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-surface-3)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${healthScore}%`, background: healthColor }}
                />
              </div>
              <p className="text-[10px] text-zinc-400 truncate">
                {criticalOpenIncidents.length} crit incidents • {conflicts.length} conflicts • {overdueTasks.length} overdue
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Active & Upcoming Sessions + Operational Incidents + Pending Approvals & Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active & Upcoming Sessions */}
        <div className="surface-card p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-subheading">Live & Upcoming Sessions</h3>
              </div>
              <button
                onClick={() => setActiveTab('stage-host')}
                className="text-[11px] font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Stage Host →
              </button>
            </div>

            <div className="mt-3 space-y-2 max-h-[250px] overflow-y-auto pr-1">
              {liveSessions.length === 0 && upcomingSessions.length === 0 ? (
                <div className="py-6 text-center text-caption">
                  No live or upcoming sessions scheduled for this project.
                </div>
              ) : (
                <>
                  {liveSessions.map((session) => (
                    <div
                      key={session.id}
                      className="rounded-lg p-2.5 space-y-1"
                      style={{
                        background: 'var(--accent-subtle)',
                        border: '1px solid var(--accent-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="badge badge-accent" style={{ fontSize: '9px' }}>
                          <span className="status-dot status-dot-live" />
                          LIVE NOW
                        </span>
                        <span className="text-[10px] font-mono text-zinc-300">{session.time}</span>
                      </div>
                      <div className="text-xs font-semibold text-white line-clamp-1">{session.title}</div>
                      <div className="text-[11px] text-zinc-300 truncate">
                        {session.speaker} • {session.stage}
                      </div>
                    </div>
                  ))}

                  {upcomingSessions.slice(0, 5).map((session) => (
                    <div
                      key={session.id}
                      className="rounded-lg p-2.5 space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`badge ${session.status === 'delayed' ? 'badge-warning' : 'badge-neutral'}`}
                          style={{ fontSize: '9px' }}
                        >
                          {session.status.toUpperCase()}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{session.time}</span>
                      </div>
                      <div className="text-xs font-medium text-zinc-100 line-clamp-1">{session.title}</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {session.speaker} • {session.stage}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between text-[11px] text-zinc-400" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <span>Total Run-of-Show: {agenda.length} sessions</span>
            <span>Completed: {agenda.filter((a) => a.status === 'completed').length}</span>
          </div>
        </div>

        {/* Operational Incidents */}
        <div className="surface-card p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <AlertOctagon className="h-4 w-4" style={{ color: openIncidents.length > 0 ? '#f87171' : 'var(--accent)' }} />
                <h3 className="text-subheading">Operational Incidents</h3>
              </div>
              <button
                onClick={() => setActiveTab('operations')}
                className="text-[11px] font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Manage All →
              </button>
            </div>

            {/* Severity breakdown pills */}
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              {[
                { label: 'Crit', count: criticalOpenIncidents.length, color: '#f87171' },
                { label: 'High', count: highOpenIncidents.length, color: '#fbbf24' },
                {
                  label: 'Med',
                  count: openIncidents.filter((i) => i.severity === 'medium').length,
                  color: '#60a5fa',
                },
                {
                  label: 'Closed',
                  count: incidentByStatus.RESOLVED + incidentByStatus.VERIFIED,
                  color: 'var(--accent)',
                },
              ].map((sev) => (
                <div
                  key={sev.label}
                  className="rounded-md p-1.5"
                  style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="text-[9px] text-zinc-400">{sev.label}</div>
                  <div className="text-xs font-bold" style={{ color: sev.color }}>
                    {sev.count}
                  </div>
                </div>
              ))}
            </div>

            {/* Incident List */}
            <div className="mt-3 space-y-2 max-h-[185px] overflow-y-auto pr-1">
              {projectIncidents.length === 0 ? (
                <div className="py-6 text-center text-caption">No operational incidents logged.</div>
              ) : (
                projectIncidents.slice(0, 5).map((inc) => (
                  <button
                    key={inc.id}
                    onClick={() => setActiveTab('operations')}
                    className="w-full text-left rounded-lg p-2.5 transition-default hover:border-zinc-600"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`badge ${
                          inc.severity === 'critical'
                            ? 'badge-error'
                            : inc.severity === 'high'
                            ? 'badge-warning'
                            : 'badge-neutral'
                        }`}
                        style={{ fontSize: '9px' }}
                      >
                        {inc.severity.toUpperCase()} • {inc.status}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500">{inc.id}</span>
                    </div>
                    <div className="text-xs font-medium text-zinc-100 mt-1 line-clamp-1">
                      {inc.title}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                      {inc.location} • Owner: {inc.responsiblePersonName || 'Unassigned'}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-zinc-400" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <span>Reported: {incidentByStatus.REPORTED}</span>
            <span>In Progress: {incidentByStatus.IN_PROGRESS + incidentByStatus.ASSIGNED}</span>
            <span>Verified: {incidentByStatus.VERIFIED}</span>
          </div>
        </div>

        {/* Pending Approvals & Overdue Tasks */}
        <div className="surface-card p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" style={{ color: '#fbbf24' }} />
                <h3 className="text-subheading">Approvals & Tasks</h3>
              </div>
              <button
                onClick={() => setActiveTab('operations')}
                className="text-[11px] font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Open Board →
              </button>
            </div>

            {/* Summary counts */}
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
              <div
                className="rounded-md p-1.5"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Approvals</div>
                <div
                  className="text-xs font-bold"
                  style={{
                    color:
                      pendingApprovalTasks.length + pendingProposals.length > 0
                        ? '#fbbf24'
                        : 'var(--accent)',
                  }}
                >
                  {pendingApprovalTasks.length + pendingProposals.length}
                </div>
              </div>
              <div
                className="rounded-md p-1.5"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Pending</div>
                <div className="text-xs font-bold text-white">{pendingTasks.length}</div>
              </div>
              <div
                className="rounded-md p-1.5"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Overdue</div>
                <div
                  className="text-xs font-bold"
                  style={{ color: overdueTasks.length > 0 ? '#f87171' : 'var(--accent)' }}
                >
                  {overdueTasks.length}
                </div>
              </div>
            </div>

            {/* Actionable list */}
            <div className="mt-3 space-y-2 max-h-[185px] overflow-y-auto pr-1">
              {pendingProposals.map((prop) => (
                <button
                  key={prop.id}
                  onClick={() => setActiveTab('operations')}
                  className="w-full text-left rounded-lg p-2.5 transition-default"
                  style={{
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="badge badge-warning" style={{ fontSize: '9px' }}>
                      INTELLIGENCE PROPOSAL
                    </span>
                    <ArrowRight className="h-3 w-3 text-amber-400" />
                  </div>
                  <div className="text-xs font-medium text-zinc-100 mt-1 line-clamp-1">
                    {prop.sourceInstruction}
                  </div>
                </button>
              ))}

              {pendingApprovalTasks.map((task) => (
                <button
                  key={task.id}
                  onClick={() => {
                    setActiveTab('operations');
                    setActiveApprovalTask(task);
                  }}
                  className="w-full text-left rounded-lg p-2.5 transition-default"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid rgba(245, 158, 11, 0.2)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="badge badge-warning" style={{ fontSize: '9px' }}>
                      TASK APPROVAL • {task.priority.toUpperCase()}
                    </span>
                    {task.dueDate && (
                      <span className="text-[10px] font-mono text-zinc-400">{task.dueDate}</span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-zinc-100 mt-1 line-clamp-1">
                    {task.title}
                  </div>
                </button>
              ))}

              {pendingProposals.length === 0 && pendingApprovalTasks.length === 0 && (
                <div className="py-6 text-center text-caption flex flex-col items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>All human-in-the-loop approvals are clear.</span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between text-[11px] text-zinc-400" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <span>Proposals waiting: {pendingProposals.length}</span>
            <span>Completed tasks: {projectTasks.filter((t) => t.status === 'completed').length}/{projectTasks.length}</span>
          </div>
        </div>
      </div>

      {/* Row 3: Critical Alerts & Detected Conflicts */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4" style={{ color: conflicts.length > 0 ? '#fbbf24' : 'var(--accent)' }} />
            <h3 className="text-subheading">Critical Alerts & Detected Conflicts</h3>
            <span className={`badge ${conflicts.length > 0 ? 'badge-warning' : 'badge-accent'}`} style={{ fontSize: '9px' }}>
              {conflicts.length} Conflict{conflicts.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('command')}
              className="btn-secondary text-[11px]"
              style={{ padding: '4px 10px' }}
            >
              <Mic2 className="h-3 w-3" style={{ color: 'var(--accent)' }} />
              <span>Resolve via Voice Command</span>
            </button>
            <button
              onClick={() => setActiveTab('operations')}
              className="btn-secondary text-[11px]"
              style={{ padding: '4px 10px' }}
            >
              <span>Open Operations</span>
            </button>
          </div>
        </div>

        {conflicts.length === 0 && criticalOpenIncidents.length === 0 ? (
          <div className="py-4 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
            <CheckCircle2 className="h-4 w-4" />
            <span>No schedule overlaps, hall clashes, speaker absences, or critical alerts detected.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {conflicts.map((conflict) => (
              <div
                key={conflict.id}
                className="rounded-lg p-3 space-y-1.5"
                style={{
                  background:
                    conflict.severity === 'critical'
                      ? 'rgba(239, 68, 68, 0.06)'
                      : 'rgba(245, 158, 11, 0.06)',
                  border: `1px solid ${
                    conflict.severity === 'critical'
                      ? 'rgba(239, 68, 68, 0.25)'
                      : 'rgba(245, 158, 11, 0.25)'
                  }`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`badge ${conflict.severity === 'critical' ? 'badge-error' : 'badge-warning'}`}
                    style={{ fontSize: '9px' }}
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {conflict.type.replace('_', ' ').toUpperCase()}
                  </span>
                  <button
                    onClick={() => setActiveTab('command')}
                    className="text-[10px] font-medium hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Resolve →
                  </button>
                </div>
                <div className="text-xs font-semibold text-white">{conflict.title}</div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">{conflict.description}</p>
                {conflict.suggestedFix && (
                  <p className="text-[10px] font-mono text-emerald-300/90">
                    Suggested fix: {conflict.suggestedFix}
                  </p>
                )}
              </div>
            ))}

            {criticalOpenIncidents.map((inc) => (
              <div
                key={`alert-${inc.id}`}
                className="rounded-lg p-3 space-y-1.5"
                style={{
                  background: 'rgba(239, 68, 68, 0.06)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="badge badge-error" style={{ fontSize: '9px' }}>
                    CRITICAL INCIDENT • {inc.status}
                  </span>
                  <button
                    onClick={() => setActiveTab('operations')}
                    className="text-[10px] font-medium hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Triage →
                  </button>
                </div>
                <div className="text-xs font-semibold text-white">{inc.title}</div>
                <p className="text-[11px] text-zinc-300">{inc.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Row 4: Volunteer Availability, Vendor Status, Speaker Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Volunteers Breakdown */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-subheading">Volunteer Availability</h3>
            </div>
            <button
              onClick={() => setActiveTab('operations')}
              className="text-[11px] hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Roster ({volunteers.length})
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10px] text-zinc-400">Available</div>
              <div className="text-base font-bold" style={{ color: 'var(--accent)' }}>{volAvailable}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10px] text-zinc-400">Busy</div>
              <div className="text-base font-bold" style={{ color: '#fbbf24' }}>{volBusy}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10px] text-zinc-400">Off Duty</div>
              <div className="text-base font-bold text-zinc-400">{volOffDuty}</div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-28 overflow-y-auto">
            {volunteers.length === 0 ? (
              <p className="text-caption">No volunteers assigned yet.</p>
            ) : (
              volunteers.slice(0, 4).map((vol) => (
                <div key={vol.id} className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-200 truncate">
                    {vol.name} <span className="text-zinc-500">({vol.team})</span>
                  </span>
                  <span
                    className={`badge ${
                      vol.availability === 'available'
                        ? 'badge-accent'
                        : vol.availability === 'busy'
                        ? 'badge-warning'
                        : 'badge-neutral'
                    }`}
                    style={{ fontSize: '9px' }}
                  >
                    {vol.availability.replace('_', ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Vendors Breakdown */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-subheading">Vendor Delivery Status</h3>
            </div>
            <button
              onClick={() => setActiveTab('operations')}
              className="text-[11px] hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Vendors ({vendors.length})
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Delivered</div>
              <div className="text-sm font-bold" style={{ color: 'var(--accent)' }}>{vendorDelivered}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Transit</div>
              <div className="text-sm font-bold text-blue-400">{vendorInProgress}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Delayed</div>
              <div className="text-sm font-bold" style={{ color: '#fbbf24' }}>{vendorDelayed}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Issue</div>
              <div className="text-sm font-bold" style={{ color: '#f87171' }}>{vendorIssue}</div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-28 overflow-y-auto">
            {vendors.length === 0 ? (
              <p className="text-caption">No vendors tracked for this event.</p>
            ) : (
              vendors.slice(0, 4).map((ven) => (
                <div key={ven.id} className="flex items-center justify-between text-[11px] gap-2">
                  <span className="text-zinc-200 truncate">
                    {ven.name} <span className="text-zinc-500">({ven.serviceCategory})</span>
                  </span>
                  <span
                    className={`badge flex-shrink-0 ${
                      ven.deliveryStatus === 'delivered'
                        ? 'badge-accent'
                        : ven.deliveryStatus === 'issue'
                        ? 'badge-error'
                        : ven.deliveryStatus === 'delayed'
                        ? 'badge-warning'
                        : 'badge-neutral'
                    }`}
                    style={{ fontSize: '9px' }}
                  >
                    {ven.deliveryStatus}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Speakers Breakdown */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-subheading">Speaker Readiness</h3>
            </div>
            <button
              onClick={() => setActiveTab('projects')}
              className="text-[11px] hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Speakers ({speakers.length})
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Confirmed</div>
              <div className="text-sm font-bold" style={{ color: 'var(--accent)' }}>{spkConfirmed}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Pending</div>
              <div className="text-sm font-bold text-zinc-200">{spkPending}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Delayed</div>
              <div className="text-sm font-bold" style={{ color: '#fbbf24' }}>{spkDelayed}</div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[9px] text-zinc-400">Unavail.</div>
              <div className="text-sm font-bold" style={{ color: '#f87171' }}>{spkUnavailable}</div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-28 overflow-y-auto">
            {speakers.length === 0 ? (
              <p className="text-caption">No speakers listed for this project.</p>
            ) : (
              speakers.slice(0, 4).map((spk) => (
                <div key={spk.id} className="flex items-center justify-between text-[11px] gap-2">
                  <span className="text-zinc-200 truncate">{spk.name}</span>
                  <span
                    className={`badge flex-shrink-0 ${
                      spk.status === 'confirmed'
                        ? 'badge-accent'
                        : spk.status === 'unavailable' || spk.status === 'declined'
                        ? 'badge-error'
                        : 'badge-warning'
                    }`}
                    style={{ fontSize: '9px' }}
                  >
                    {spk.status}
                    {spk.status === 'delayed' && spk.delayMinutes ? ` (+${spk.delayMinutes}m)` : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
