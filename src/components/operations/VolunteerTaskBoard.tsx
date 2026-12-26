'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Task, TaskPriority, TaskStatus, Volunteer } from '@/lib/types';
import {
  Users,
  Plus,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Search,
  Link2,
  X,
  UserPlus,
  ListChecks,
  ShieldAlert,
} from 'lucide-react';

interface VolunteerTaskBoardProps {
  onReviewApproval: (task: Task) => void;
  onInspectExecution: (task: Task) => void;
}

const AVAILABILITY_STYLES: Record<
  Volunteer['availability'],
  { label: string; badge: string; dot: string }
> = {
  available: { label: 'Available', badge: 'badge-accent', dot: '#34d399' },
  busy: { label: 'Busy', badge: 'badge-warning', dot: '#f59e0b' },
  off_duty: { label: 'Off Duty', badge: 'badge-neutral', dot: '#71717a' },
};

export function VolunteerTaskBoard({
  onReviewApproval,
  onInspectExecution,
}: VolunteerTaskBoardProps) {
  const {
    projects,
    selectedProjectId,
    tasks,
    agents,
    addVolunteer,
    updateVolunteer,
    createTask,
    updateTask,
    updateTaskStatus,
    verifyTaskCompletion,
  } = useEchoFrame();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const volunteers = activeProject?.volunteers || [];
  const halls = activeProject?.halls || [];

  const projectTasks = useMemo(
    () => tasks.filter((t) => !selectedProjectId || t.projectId === selectedProjectId),
    [tasks, selectedProjectId]
  );

  // Task Filters: Team, Person, Hall, Priority, Status + Search
  const [filterTeam, setFilterTeam] = useState<string>('all');
  const [filterPerson, setFilterPerson] = useState<string>('all');
  const [filterHall, setFilterHall] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | TaskPriority>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [taskSearch, setTaskSearch] = useState('');

  // Volunteer Filter
  const [volTeamFilter, setVolTeamFilter] = useState<string>('all');

  // Modals
  const [showAddVolunteer, setShowAddVolunteer] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);

  // New Volunteer form state
  const [volName, setVolName] = useState('');
  const [volRole, setVolRole] = useState('');
  const [volTeam, setVolTeam] = useState('AV Tech');
  const [volHall, setVolHall] = useState(halls[0]?.name || 'Kalam Grand Auditorium');
  const [volPhone, setVolPhone] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volAvailability, setVolAvailability] = useState<Volunteer['availability']>('available');

  // New Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskTeam, setTaskTeam] = useState('AV Tech');
  const [taskPersonId, setTaskPersonId] = useState('');
  const [taskHall, setTaskHall] = useState(halls[0]?.name || '');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskAgentId, setTaskAgentId] = useState(agents[0]?.id || 'agent-chronos');
  const [taskDependsOn, setTaskDependsOn] = useState<string[]>([]);
  const [taskRequiresApproval, setTaskRequiresApproval] = useState(false);

  const uniqueTeams = useMemo(() => {
    const set = new Set<string>(['AV Tech', 'Stage Ops', 'Registration', 'Hospitality']);
    volunteers.forEach((v) => v.team && set.add(v.team));
    projectTasks.forEach((t) => t.assignedTeam && set.add(t.assignedTeam));
    return Array.from(set);
  }, [volunteers, projectTasks]);

  const uniqueHalls = useMemo(() => {
    const set = new Set<string>();
    halls.forEach((h) => set.add(h.name));
    volunteers.forEach((v) => v.assignedHall && set.add(v.assignedHall));
    projectTasks.forEach((t) => t.hall && set.add(t.hall));
    return Array.from(set);
  }, [halls, volunteers, projectTasks]);

  const teamStats = useMemo(() => {
    return uniqueTeams.map((team) => {
      const members = volunteers.filter((v) => v.team === team);
      const avail = members.filter((v) => v.availability === 'available').length;
      const busy = members.filter((v) => v.availability === 'busy').length;
      const activeTasks = projectTasks.filter(
        (t) => t.assignedTeam === team && t.status !== 'completed'
      ).length;
      return { team, total: members.length, avail, busy, activeTasks };
    });
  }, [uniqueTeams, volunteers, projectTasks]);

  const filteredVolunteers = useMemo(() => {
    return volunteers.filter((v) => volTeamFilter === 'all' || v.team === volTeamFilter);
  }, [volunteers, volTeamFilter]);

  const filteredTasks = useMemo(() => {
    return projectTasks.filter((t) => {
      if (filterTeam !== 'all' && t.assignedTeam !== filterTeam) return false;
      if (
        filterPerson !== 'all' &&
        t.assignedPersonId !== filterPerson &&
        t.assignedPersonName !== filterPerson
      ) {
        return false;
      }
      if (filterHall !== 'all' && t.hall !== filterHall) return false;
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (taskSearch.trim()) {
        const q = taskSearch.toLowerCase();
        const hay = `${t.title} ${t.description} ${t.assignedPersonName || ''} ${t.assignedTeam || ''} ${t.hall || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectTasks, filterTeam, filterPerson, filterHall, filterPriority, filterStatus, taskSearch]);

  const handleAddVolunteer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!volName.trim() || !activeProject) return;
    addVolunteer(activeProject.id, {
      name: volName.trim(),
      role: volRole.trim() || 'Operations Volunteer',
      team: volTeam,
      assignedHall: volHall,
      phone: volPhone.trim() || '+91 98000 00000',
      email: volEmail.trim() || 'volunteer@thinkforbharat.org',
      availability: volAvailability,
    });
    setVolName('');
    setVolRole('');
    setVolPhone('');
    setVolEmail('');
    setShowAddVolunteer(false);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !activeProject) return;
    const person = volunteers.find((v) => v.id === taskPersonId);

    createTask({
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      title: taskTitle.trim(),
      description: taskDesc.trim() || taskTitle.trim(),
      assignedAgentId: taskAgentId,
      assignedTeam: person?.team || taskTeam,
      assignedPersonId: person?.id,
      assignedPersonName: person?.name,
      hall: taskHall || person?.assignedHall,
      priority: taskPriority,
      dueDate: taskDueDate.trim() || undefined,
      dependsOn: taskDependsOn.length > 0 ? taskDependsOn : undefined,
      requiresApproval: taskRequiresApproval,
      status: taskRequiresApproval
        ? 'awaiting_approval'
        : taskDependsOn.length > 0
        ? 'backlog'
        : 'in_progress',
      actionPayload: {
        actionType: 'incident_action',
        recipient: person?.name || taskTeam,
        messageContent: taskDesc.trim() || taskTitle.trim(),
      },
    });

    setTaskTitle('');
    setTaskDesc('');
    setTaskDueDate('');
    setTaskDependsOn([]);
    setShowAddTask(false);
  };

  const handleReassignTaskPerson = (task: Task, volId: string) => {
    const vol = volunteers.find((v) => v.id === volId);
    updateTask({
      ...task,
      assignedPersonId: vol?.id,
      assignedPersonName: vol?.name,
      assignedTeam: vol?.team || task.assignedTeam,
      hall: task.hall || vol?.assignedHall,
    });
  };

  const toggleDependencySelection = (depId: string) => {
    setTaskDependsOn((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  };

  return (
    <div className="space-y-6">
      {/* Team Management Overview */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>Teams &amp; Volunteer Directory ({volunteers.length})</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Manage event teams, role assignments, hall coverage, and real-time volunteer availability.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddVolunteer((v) => !v)}
              className="btn-secondary text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Volunteer</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddTask((v) => !v)}
              className="btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Assign Task</span>
            </button>
          </div>
        </div>

        {/* Team Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {teamStats.map((ts) => {
            const isSelected = volTeamFilter === ts.team;
            return (
              <button
                key={ts.team}
                type="button"
                onClick={() => setVolTeamFilter(isSelected ? 'all' : ts.team)}
                className="text-left rounded-lg p-3 transition-all"
                style={{
                  background: isSelected ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                  border: `1px solid ${isSelected ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">{ts.team}</span>
                  <span className="text-[10px] font-mono text-zinc-400">{ts.total} staff</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                  <span className="text-emerald-400">{ts.avail} avail</span>
                  <span className="text-amber-400">{ts.busy} busy</span>
                  <span className="text-zinc-500">• {ts.activeTasks} open tasks</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Add Volunteer Form */}
        {showAddVolunteer && (
          <form
            onSubmit={handleAddVolunteer}
            className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-strong)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-white">Add Volunteer to {activeProject?.title}</h3>
              <button type="button" onClick={() => setShowAddVolunteer(false)} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={volName}
                onChange={(e) => setVolName(e.target.value)}
                placeholder="Full Name *"
                className="input-field text-xs py-1.5"
              />
              <input
                type="text"
                value={volRole}
                onChange={(e) => setVolRole(e.target.value)}
                placeholder="Role (e.g. Stage Lead)"
                className="input-field text-xs py-1.5"
              />
              <select
                value={volTeam}
                onChange={(e) => setVolTeam(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                {uniqueTeams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={volHall}
                onChange={(e) => setVolHall(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                {uniqueHalls.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
                <option value="All Zones">All Zones</option>
              </select>
              <input
                type="text"
                value={volPhone}
                onChange={(e) => setVolPhone(e.target.value)}
                placeholder="Phone (+91...)"
                className="input-field text-xs py-1.5"
              />
              <select
                value={volAvailability}
                onChange={(e) => setVolAvailability(e.target.value as Volunteer['availability'])}
                className="input-field text-xs py-1.5"
              >
                <option value="available">Available</option>
                <option value="busy">Busy</option>
                <option value="off_duty">Off Duty</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddVolunteer(false)} className="btn-secondary text-xs py-1 px-3">
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs py-1 px-3">
                Save Volunteer
              </button>
            </div>
          </form>
        )}

        {/* Volunteer Directory Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredVolunteers.map((vol) => {
            const availInfo = AVAILABILITY_STYLES[vol.availability];
            const assignedCount = projectTasks.filter(
              (t) => t.assignedPersonId === vol.id && t.status !== 'completed'
            ).length;

            return (
              <div
                key={vol.id}
                className="rounded-xl p-3.5 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">{vol.name}</div>
                    <div className="text-[11px] text-zinc-400">{vol.role}</div>
                  </div>
                  <span className={`badge ${availInfo.badge}`} style={{ fontSize: '10px' }}>
                    <span className="status-dot" style={{ background: availInfo.dot }} />
                    {availInfo.label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">Team</label>
                    <select
                      value={vol.team}
                      onChange={(e) =>
                        activeProject && updateVolunteer(activeProject.id, { ...vol, team: e.target.value })
                      }
                      className="input-field py-1 px-2 text-[11px]"
                    >
                      {uniqueTeams.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">Availability</label>
                    <select
                      value={vol.availability}
                      onChange={(e) =>
                        activeProject &&
                        updateVolunteer(activeProject.id, {
                          ...vol,
                          availability: e.target.value as Volunteer['availability'],
                        })
                      }
                      className="input-field py-1 px-2 text-[11px]"
                    >
                      <option value="available">Available</option>
                      <option value="busy">Busy</option>
                      <option value="off_duty">Off Duty</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-zinc-800/70">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 text-emerald-400 shrink-0" />
                    {vol.assignedHall}
                  </span>
                  <span className="font-mono shrink-0">{assignedCount} active tasks</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Task Form */}
      {showAddTask && (
        <form
          onSubmit={handleCreateTask}
          className="rounded-xl p-4 space-y-3"
          style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-strong)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">Create &amp; Assign Operations Task</h3>
            <button type="button" onClick={() => setShowAddTask(false)} className="text-zinc-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Task Title *</label>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g. Swap Hall B HDMI 2.1 matrix splitter"
                className="input-field text-xs py-1.5"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Priority</label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                className="input-field text-xs py-1.5"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Description</label>
              <input
                type="text"
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder="Actionable instructions and hall requirements..."
                className="input-field text-xs py-1.5"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Assign Person</label>
              <select
                value={taskPersonId}
                onChange={(e) => {
                  setTaskPersonId(e.target.value);
                  const v = volunteers.find((item) => item.id === e.target.value);
                  if (v) {
                    setTaskTeam(v.team);
                    setTaskHall(v.assignedHall);
                  }
                }}
                className="input-field text-xs py-1.5"
              >
                <option value="">Unassigned (Team Pool)</option>
                {volunteers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.team} • {v.availability})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Team</label>
              <select
                value={taskTeam}
                onChange={(e) => setTaskTeam(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                {uniqueTeams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Hall / Zone</label>
              <select
                value={taskHall}
                onChange={(e) => setTaskHall(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                <option value="">General Venue</option>
                {uniqueHalls.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Due Date / Time</label>
              <input
                type="text"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                placeholder="e.g. Day 1 • 02:00 PM"
                className="input-field text-xs py-1.5"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-zinc-500 block mb-1">Coordinating Agent</label>
              <select
                value={taskAgentId}
                onChange={(e) => setTaskAgentId(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.avatar} {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-4">
              <input
                id="vol-task-approval"
                type="checkbox"
                checked={taskRequiresApproval}
                onChange={(e) => setTaskRequiresApproval(e.target.checked)}
                className="accent-emerald-500"
              />
              <label htmlFor="vol-task-approval" className="text-xs text-zinc-300 cursor-pointer">
                Require supervisor approval
              </label>
            </div>
          </div>

          {projectTasks.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase text-zinc-500 block">
                Prerequisite Dependencies (optional)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {projectTasks.slice(0, 12).map((pt) => {
                  const selected = taskDependsOn.includes(pt.id);
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => toggleDependencySelection(pt.id)}
                      className="text-[10px] px-2 py-1 rounded border transition-colors"
                      style={{
                        background: selected ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                        borderColor: selected ? 'var(--accent-border)' : 'var(--border-subtle)',
                        color: selected ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {selected ? '✓ ' : ''}
                      {pt.title.slice(0, 42)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddTask(false)} className="btn-secondary text-xs py-1 px-3">
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs py-1 px-3">
              Create Task
            </button>
          </div>
        </form>
      )}

      {/* Task Board with 5 Required Filters: Team, Person, Hall, Priority, Status */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ListChecks className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Task Assignment &amp; Completion Verification ({filteredTasks.length})</span>
          </h2>
        </div>

        {/* 5-Filter Toolbar */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 p-3 rounded-lg"
          style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              placeholder="Search tasks..."
              className="input-field pl-8 py-1.5 text-xs"
            />
          </div>

          <select
            value={filterTeam}
            onChange={(e) => setFilterTeam(e.target.value)}
            className="input-field py-1.5 px-2 text-xs"
            aria-label="Filter by Team"
          >
            <option value="all">All Teams</option>
            {uniqueTeams.map((t) => (
              <option key={t} value={t}>
                Team: {t}
              </option>
            ))}
          </select>

          <select
            value={filterPerson}
            onChange={(e) => setFilterPerson(e.target.value)}
            className="input-field py-1.5 px-2 text-xs"
            aria-label="Filter by Person"
          >
            <option value="all">All People</option>
            {volunteers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            value={filterHall}
            onChange={(e) => setFilterHall(e.target.value)}
            className="input-field py-1.5 px-2 text-xs"
            aria-label="Filter by Hall"
          >
            <option value="all">All Halls</option>
            {uniqueHalls.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>

          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value as 'all' | TaskPriority)}
            className="input-field py-1.5 px-2 text-xs"
            aria-label="Filter by Priority"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
            className="input-field py-1.5 px-2 text-xs"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="backlog">Queued</option>
            <option value="in_progress">In Progress</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed / Rejected</option>
          </select>
        </div>

        {/* Task List */}
        <div className="space-y-2.5">
          {filteredTasks.length === 0 ? (
            <div className="surface-1 rounded-xl p-8 text-center text-xs text-zinc-400">
              No tasks match the selected Team, Person, Hall, Priority, or Status filters.
            </div>
          ) : (
            filteredTasks.map((task) => {
              const depTasks = (task.dependsOn || [])
                .map((id) => tasks.find((t) => t.id === id))
                .filter((d): d is Task => Boolean(d));
              const hasBlockedDep = depTasks.some(
                (d) => d.status !== 'completed' && d.lifecycleState !== 'succeeded'
              );

              return (
                <div
                  key={task.id}
                  className="rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  style={{
                    background: 'var(--bg-surface-1)',
                    border: `1px solid ${
                      task.completionVerified
                        ? 'rgba(52, 211, 153, 0.3)'
                        : task.status === 'awaiting_approval'
                        ? 'rgba(245, 158, 11, 0.3)'
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`badge ${
                          task.priority === 'critical'
                            ? 'badge-error'
                            : task.priority === 'high'
                            ? 'badge-warning'
                            : 'badge-neutral'
                        } uppercase`}
                        style={{ fontSize: '9px' }}
                      >
                        {task.priority}
                      </span>
                      {task.assignedTeam && (
                        <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                          {task.assignedTeam}
                        </span>
                      )}
                      {task.hall && (
                        <span className="badge badge-neutral flex items-center gap-1" style={{ fontSize: '10px' }}>
                          <MapPin className="h-2.5 w-2.5 text-emerald-400" />
                          {task.hall}
                        </span>
                      )}
                      {task.dueDate && (
                        <span className="badge badge-neutral flex items-center gap-1" style={{ fontSize: '10px' }}>
                          <Clock className="h-2.5 w-2.5 text-amber-400" />
                          Due: {task.dueDate}
                        </span>
                      )}
                      {task.completionVerified && (
                        <span className="badge badge-accent flex items-center gap-1" style={{ fontSize: '10px' }}>
                          <ShieldCheck className="h-3 w-3" />
                          Verified {task.verifiedBy ? `by ${task.verifiedBy}` : ''}
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-semibold text-white">{task.title}</h4>
                    <p className="text-[11px] text-zinc-400">{task.description}</p>

                    {depTasks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                          <Link2 className="h-3 w-3" /> Depends on:
                        </span>
                        {depTasks.map((dep) => {
                          const depDone = dep.status === 'completed';
                          return (
                            <span
                              key={dep.id}
                              className={`badge ${depDone ? 'badge-accent' : 'badge-warning'}`}
                              style={{ fontSize: '9px' }}
                            >
                              {depDone ? '✓' : '⏳'} {dep.title.slice(0, 34)}
                            </span>
                          );
                        })}
                        {hasBlockedDep && (
                          <span className="text-[10px] text-amber-400 font-medium">
                            (Blocked until prerequisites finish)
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={task.assignedPersonId || ''}
                      onChange={(e) => handleReassignTaskPerson(task, e.target.value)}
                      className="input-field py-1 px-2 text-[11px] w-auto"
                      title="Assign volunteer"
                    >
                      <option value="">Assign Volunteer…</option>
                      {volunteers.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.team})
                        </option>
                      ))}
                    </select>

                    <select
                      value={task.status}
                      onChange={(e) => updateTaskStatus(task.id, e.target.value as TaskStatus)}
                      className="input-field py-1 px-2 text-[11px] w-auto"
                      title="Update task status"
                    >
                      <option value="backlog">Queued</option>
                      <option value="in_progress">In Progress</option>
                      <option value="awaiting_approval">Awaiting Approval</option>
                      <option value="completed">Completed</option>
                      <option value="failed">Failed / Rejected</option>
                    </select>

                    {task.status === 'awaiting_approval' && (
                      <button
                        type="button"
                        onClick={() => onReviewApproval(task)}
                        className="btn-secondary text-[11px] py-1 px-2.5 text-amber-300 border-amber-500/30"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        <span>Review</span>
                      </button>
                    )}

                    {!task.completionVerified && (
                      <button
                        type="button"
                        disabled={hasBlockedDep}
                        onClick={() => verifyTaskCompletion(task.id, 'Event Director')}
                        className="btn-primary text-[11px] py-1 px-2.5"
                        title={
                          hasBlockedDep
                            ? 'Complete prerequisite dependencies first'
                            : 'Mark completed & verify sign-off'
                        }
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Verify Done</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onInspectExecution(task)}
                      className="btn-ghost text-[11px] py-1 px-2"
                    >
                      Logs
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
