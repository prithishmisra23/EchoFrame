'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Task, TaskPriority, TaskStatus, Volunteer } from '@/lib/types';
import { getProjectTasks, isTaskOverdue } from '@/lib/selectors';
import { TaskItemCard } from './TaskItemCard';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  SearchFilterBar,
  Select,
  StatusIndicator,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Users,
  Plus,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Link2,
  UserPlus,
  ShieldAlert,
  LayoutList,
  Kanban,
  Phone,
  Mail,
} from 'lucide-react';

interface VolunteerTaskBoardProps {
  onReviewApproval: (task: Task) => void;
  onInspectExecution: (task: Task) => void;
}

const AVAILABILITY_META: Record<
  Volunteer['availability'],
  { label: string; tone: BadgeVariant }
> = {
  available: { label: 'Available', tone: 'success' },
  busy: { label: 'Busy', tone: 'warning' },
  off_duty: { label: 'Off Duty', tone: 'neutral' },
};

const PRIORITY_BADGE: Record<TaskPriority, BadgeVariant> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

const TASK_STATUS_META: Record<TaskStatus, { label: string; tone: BadgeVariant }> = {
  backlog: { label: 'Queued', tone: 'neutral' },
  in_progress: { label: 'In Progress', tone: 'info' },
  awaiting_approval: { label: 'Awaiting Approval', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed / Rejected', tone: 'danger' },
};

export function VolunteersDirectory() {
  const { projects, selectedProjectId, tasks, addVolunteer, updateVolunteer } = useEchoFrame();
  const { toast } = useToast();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const scopedProjects = useMemo(
    () => (selectedProjectId ? projects.filter((p) => p.id === selectedProjectId) : projects),
    [projects, selectedProjectId]
  );

  const volunteers = useMemo(
    () =>
      scopedProjects.flatMap((proj) =>
        (proj.volunteers || []).map((v) => ({
          ...v,
          _projectId: proj.id,
          _projectTitle: proj.title,
        }))
      ),
    [scopedProjects]
  );

  const halls = activeProject?.halls || [];
  const projectTasks = useMemo(
    () => getProjectTasks(tasks, selectedProjectId),
    [tasks, selectedProjectId]
  );

  const [volSearch, setVolSearch] = useState('');
  const [volTeamFilter, setVolTeamFilter] = useState<string>('all');
  const [volAvailFilter, setVolAvailFilter] = useState<'all' | Volunteer['availability']>('all');
  const [showAddVolunteer, setShowAddVolunteer] = useState(false);

  // Add Volunteer form
  const [volProjectId, setVolProjectId] = useState(activeProject?.id || projects[0]?.id || '');
  const [volName, setVolName] = useState('');
  const [volRole, setVolRole] = useState('');
  const [volTeam, setVolTeam] = useState('AV Tech');
  const [volHall, setVolHall] = useState(halls[0]?.name || 'Main Venue');
  const [volPhone, setVolPhone] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volAvailability, setVolAvailability] = useState<Volunteer['availability']>('available');

  const openAddVolunteerDialog = () => {
    setVolProjectId(activeProject?.id || projects[0]?.id || '');
    setVolHall(activeProject?.halls?.[0]?.name || 'Main Venue');
    setShowAddVolunteer(true);
  };

  const uniqueTeams = useMemo(() => {
    const set = new Set<string>(['AV Tech', 'Stage Ops', 'Registration', 'Hospitality']);
    volunteers.forEach((v) => v.team && set.add(v.team));
    return Array.from(set);
  }, [volunteers]);

  const uniqueHalls = useMemo(() => {
    const set = new Set<string>();
    scopedProjects.forEach((p) => (p.halls || []).forEach((h) => set.add(h.name)));
    volunteers.forEach((v) => v.assignedHall && set.add(v.assignedHall));
    return Array.from(set);
  }, [scopedProjects, volunteers]);

  const teamStats = useMemo(() => {
    return uniqueTeams.map((team) => {
      const members = volunteers.filter((v) => v.team === team);
      const avail = members.filter((v) => v.availability === 'available').length;
      const busy = members.filter((v) => v.availability === 'busy').length;
      const activeTasks = projectTasks.filter(
        (t) => t.assignedTeam === team && t.status !== 'completed' && t.status !== 'failed'
      ).length;
      return { team, total: members.length, avail, busy, activeTasks };
    });
  }, [uniqueTeams, volunteers, projectTasks]);

  const filteredVolunteers = useMemo(() => {
    return volunteers.filter((v) => {
      if (volTeamFilter !== 'all' && v.team !== volTeamFilter) return false;
      if (volAvailFilter !== 'all' && v.availability !== volAvailFilter) return false;
      if (volSearch.trim()) {
        const q = volSearch.toLowerCase();
        const hay = `${v.name} ${v.role} ${v.team} ${v.assignedHall} ${v.phone} ${v.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [volunteers, volTeamFilter, volAvailFilter, volSearch]);

  const handleAddVolunteer = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProjectId = volProjectId || activeProject?.id;
    if (!volName.trim() || !targetProjectId) return;

    addVolunteer(targetProjectId, {
      name: volName.trim(),
      role: volRole.trim() || 'Operations Volunteer',
      team: volTeam,
      assignedHall: volHall || 'All Zones',
      phone: volPhone.trim() || '+91 98000 00000',
      email: volEmail.trim() || 'volunteer@echoframe.org',
      availability: volAvailability,
    });

    toast({
      title: 'Volunteer added',
      description: `${volName.trim()} joined ${volTeam}.`,
      variant: 'success',
    });

    setVolName('');
    setVolRole('');
    setVolPhone('');
    setVolEmail('');
    setShowAddVolunteer(false);
  };

  return (
    <div className="space-y-4">
      {/* Team Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {teamStats.map((ts) => {
          const isSelected = volTeamFilter === ts.team;
          return (
            <button
              key={ts.team}
              type="button"
              onClick={() => setVolTeamFilter(isSelected ? 'all' : ts.team)}
              className="text-left rounded-[12px] p-3.5 transition-default cursor-pointer"
              style={{
                background: isSelected ? 'var(--accent-subtle)' : 'var(--bg-surface-1)',
                border: `1px solid ${isSelected ? 'var(--accent-border)' : 'var(--border-default)'}`,
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ts.team}
                </span>
                <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                  {ts.total} staff
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span style={{ color: 'var(--status-success)' }}>{ts.avail} avail</span>
                <span style={{ color: 'var(--status-warning)' }}>{ts.busy} busy</span>
                <span style={{ color: 'var(--text-tertiary)' }}>• {ts.activeTasks} open tasks</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter & Add Bar */}
      <SearchFilterBar
        searchValue={volSearch}
        onSearchChange={setVolSearch}
        placeholder="Search volunteer name, role, hall, phone..."
        ariaLabel="Search volunteers"
        resultCount={filteredVolunteers.length}
        filters={
          <>
            <Select
              aria-label="Filter volunteers by team"
              value={volTeamFilter}
              onChange={(e) => setVolTeamFilter(e.target.value)}
              containerClassName="w-40"
            >
              <option value="all">All Teams</option>
              {uniqueTeams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter volunteers by availability"
              value={volAvailFilter}
              onChange={(e) =>
                setVolAvailFilter(e.target.value as 'all' | Volunteer['availability'])
              }
              containerClassName="w-40"
            >
              <option value="all">All Availability</option>
              <option value="available">Available</option>
              <option value="busy">Busy</option>
              <option value="off_duty">Off Duty</option>
            </Select>
          </>
        }
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={openAddVolunteerDialog}
            leftIcon={<UserPlus className="h-3.5 w-3.5" />}
          >
            Add Volunteer
          </Button>
        }
      />

      {/* Directory Table */}
      {filteredVolunteers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No volunteers match current filters"
          description="Adjust your team or availability filter, or add a new team member."
          action={
            <Button variant="primary" size="sm" onClick={openAddVolunteerDialog}>
              Add Volunteer
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Volunteer &amp; Role</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>Assigned Hall</TableHead>
              <TableHead>Availability</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Assigned Tasks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredVolunteers.map((vol) => {
              const availMeta = AVAILABILITY_META[vol.availability];
              const assignedTasks = projectTasks.filter(
                (t) =>
                  (t.assignedPersonId === vol.id || t.assignedPersonName === vol.name) &&
                  t.status !== 'completed' &&
                  t.status !== 'failed'
              );

              return (
                <TableRow key={`${vol._projectId}-${vol.id}`}>
                  <TableCell>
                    <div>
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {vol.name}
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {vol.role}
                        {!selectedProjectId && (
                          <span style={{ color: 'var(--text-tertiary)' }}> • {vol._projectTitle}</span>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Select
                      aria-label={`Change team for ${vol.name}`}
                      value={vol.team}
                      onChange={(e) => {
                        updateVolunteer(vol._projectId, { ...vol, team: e.target.value });
                        toast({ title: 'Team updated', description: `${vol.name} → ${e.target.value}` });
                      }}
                      className="h-8 text-xs min-w-[130px]"
                    >
                      {uniqueTeams.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-primary)' }}>
                      <MapPin className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>{vol.assignedHall}</span>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-col gap-1.5 min-w-[130px]">
                      <StatusIndicator status={availMeta.tone} label={availMeta.label} />
                      <Select
                        aria-label={`Change availability for ${vol.name}`}
                        value={vol.availability}
                        onChange={(e) => {
                          const next = e.target.value as Volunteer['availability'];
                          updateVolunteer(vol._projectId, { ...vol, availability: next });
                          toast({
                            title: 'Availability updated',
                            description: `${vol.name} is now ${AVAILABILITY_META[next].label}.`,
                          });
                        }}
                        className="h-7 text-[11px]"
                      >
                        <option value="available">Available</option>
                        <option value="busy">Busy</option>
                        <option value="off_duty">Off Duty</option>
                      </Select>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <div
                        className="flex items-center gap-1.5 font-mono"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Phone className="h-3 w-3 flex-shrink-0" />
                        <span>{vol.phone}</span>
                      </div>
                      <div
                        className="flex items-center gap-1.5"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        <Mail className="h-3 w-3 flex-shrink-0" />
                        <span className="truncate max-w-[170px]">{vol.email}</span>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    {assignedTasks.length === 0 ? (
                      <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        No open tasks
                      </span>
                    ) : (
                      <div className="space-y-1 max-w-[220px]">
                        <Badge variant="accent" size="sm">
                          {assignedTasks.length} active
                        </Badge>
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                          {assignedTasks[0].title}
                        </div>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* Add Volunteer Dialog */}
      <Dialog
        open={showAddVolunteer}
        onClose={() => setShowAddVolunteer(false)}
        title="Add Volunteer"
        description="Assign a staff member or volunteer to an event team and hall."
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAddVolunteer(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-volunteer-form" variant="primary" size="sm">
              Save Volunteer
            </Button>
          </>
        }
      >
        <form
          id="add-volunteer-form"
          onSubmit={handleAddVolunteer}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <Input
            label="Full Name"
            required
            value={volName}
            onChange={(e) => setVolName(e.target.value)}
            placeholder="e.g. Ananya Rao"
          />
          <Input
            label="Role"
            value={volRole}
            onChange={(e) => setVolRole(e.target.value)}
            placeholder="e.g. Stage Lead"
          />
          <Select
            label="Event"
            value={volProjectId}
            onChange={(e) => setVolProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
          <Select label="Team" value={volTeam} onChange={(e) => setVolTeam(e.target.value)}>
            {uniqueTeams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Select
            label="Assigned Hall"
            value={volHall}
            onChange={(e) => setVolHall(e.target.value)}
          >
            {uniqueHalls.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
            <option value="All Zones">All Zones</option>
          </Select>
          <Select
            label="Availability"
            value={volAvailability}
            onChange={(e) => setVolAvailability(e.target.value as Volunteer['availability'])}
          >
            <option value="available">Available</option>
            <option value="busy">Busy</option>
            <option value="off_duty">Off Duty</option>
          </Select>
          <Input
            label="Phone"
            value={volPhone}
            onChange={(e) => setVolPhone(e.target.value)}
            placeholder="+91 98000 00000"
          />
          <Input
            label="Email"
            type="email"
            value={volEmail}
            onChange={(e) => setVolEmail(e.target.value)}
            placeholder="name@event.org"
          />
        </form>
      </Dialog>
    </div>
  );
}

export function VolunteerTaskBoard({
  onReviewApproval,
  onInspectExecution,
}: VolunteerTaskBoardProps) {
  const {
    projects,
    selectedProjectId,
    tasks,
    agents,
    createTask,
    updateTask,
    updateTaskStatus,
    verifyTaskCompletion,
  } = useEchoFrame();
  const { toast } = useToast();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

  // 7 Required Filters: Event, Priority, Status, Assignee (Person), Team, Hall, Due Date (+ search)
  const [filterEventOverride, setFilterEventOverride] = useState<string | null>(null);
  const filterEventId = filterEventOverride ?? (selectedProjectId || 'all');
  const [filterPriority, setFilterPriority] = useState<'all' | TaskPriority>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [filterPerson, setFilterPerson] = useState<string>('all');
  const [filterTeam, setFilterTeam] = useState<string>('all');
  const [filterHall, setFilterHall] = useState<string>('all');
  const [filterDueDate, setFilterDueDate] = useState<'all' | 'overdue' | 'has_due' | 'no_due'>('all');
  const [taskSearch, setTaskSearch] = useState('');

  const [showAddTask, setShowAddTask] = useState(false);

  // New Task form state
  const [taskProjectId, setTaskProjectId] = useState(activeProject?.id || projects[0]?.id || '');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskTeam, setTaskTeam] = useState('AV Tech');
  const [taskPersonId, setTaskPersonId] = useState('');
  const [taskHall, setTaskHall] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskAgentId, setTaskAgentId] = useState(agents[0]?.id || 'agent-chronos');
  const [taskDependsOn, setTaskDependsOn] = useState<string[]>([]);
  const [taskRequiresApproval, setTaskRequiresApproval] = useState(false);

  const openAddTaskDialog = () => {
    setTaskProjectId(activeProject?.id || projects[0]?.id || '');
    setShowAddTask(true);
  };

  const scopedVolunteers = useMemo(() => {
    const targetProjects =
      filterEventId === 'all' ? projects : projects.filter((p) => p.id === filterEventId);
    return targetProjects.flatMap((p) => p.volunteers || []);
  }, [projects, filterEventId]);

  const formProject = projects.find((p) => p.id === taskProjectId) || activeProject;
  const formVolunteers = formProject?.volunteers || [];
  const formHalls = formProject?.halls || [];

  const scopedTasks = useMemo(
    () => getProjectTasks(tasks, filterEventId === 'all' ? null : filterEventId),
    [tasks, filterEventId]
  );

  const uniqueTeams = useMemo(() => {
    const set = new Set<string>(['AV Tech', 'Stage Ops', 'Registration', 'Hospitality']);
    scopedVolunteers.forEach((v) => v.team && set.add(v.team));
    scopedTasks.forEach((t) => t.assignedTeam && set.add(t.assignedTeam));
    return Array.from(set);
  }, [scopedVolunteers, scopedTasks]);

  const uniqueHalls = useMemo(() => {
    const set = new Set<string>();
    const targetProjects =
      filterEventId === 'all' ? projects : projects.filter((p) => p.id === filterEventId);
    targetProjects.forEach((p) => (p.halls || []).forEach((h) => set.add(h.name)));
    scopedVolunteers.forEach((v) => v.assignedHall && set.add(v.assignedHall));
    scopedTasks.forEach((t) => t.hall && set.add(t.hall));
    return Array.from(set);
  }, [projects, filterEventId, scopedVolunteers, scopedTasks]);

  const filteredTasks = useMemo(() => {
    return scopedTasks.filter((t) => {
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterPerson === 'unassigned') {
        if (t.assignedPersonId || t.assignedPersonName) return false;
      } else if (
        filterPerson !== 'all' &&
        t.assignedPersonId !== filterPerson &&
        t.assignedPersonName !== filterPerson
      ) {
        return false;
      }
      if (filterTeam !== 'all' && t.assignedTeam !== filterTeam) return false;
      if (filterHall !== 'all' && t.hall !== filterHall) return false;
      if (filterDueDate === 'overdue' && !isTaskOverdue(t)) return false;
      if (filterDueDate === 'has_due' && !t.dueDate) return false;
      if (filterDueDate === 'no_due' && Boolean(t.dueDate)) return false;

      if (taskSearch.trim()) {
        const q = taskSearch.toLowerCase();
        const hay = `${t.title} ${t.description} ${t.assignedPersonName || ''} ${
          t.assignedTeam || ''
        } ${t.hall || ''} ${t.projectTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    scopedTasks,
    filterPriority,
    filterStatus,
    filterPerson,
    filterTeam,
    filterHall,
    filterDueDate,
    taskSearch,
  ]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !formProject) return;
    const person = formVolunteers.find((v) => v.id === taskPersonId);

    createTask({
      projectId: formProject.id,
      projectTitle: formProject.title,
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

    toast({
      title: 'Task created',
      description: `"${taskTitle.trim()}" added to ${formProject.title}.`,
      variant: 'success',
    });

    setTaskTitle('');
    setTaskDesc('');
    setTaskDueDate('');
    setTaskPersonId('');
    setTaskDependsOn([]);
    setShowAddTask(false);
  };

  const handleReassignTaskPerson = (task: Task, volId: string) => {
    const taskProj = projects.find((p) => p.id === task.projectId);
    const pool = taskProj?.volunteers || scopedVolunteers;
    const vol = pool.find((v) => v.id === volId);
    updateTask({
      ...task,
      assignedPersonId: vol?.id,
      assignedPersonName: vol?.name,
      assignedTeam: vol?.team || task.assignedTeam,
      hall: task.hall || vol?.assignedHall,
    });
    toast({
      title: vol ? 'Task assigned' : 'Task unassigned',
      description: vol ? `Assigned to ${vol.name}.` : `${task.title} returned to team pool.`,
      variant: 'info',
    });
  };

  const toggleDependencySelection = (depId: string) => {
    setTaskDependsOn((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  };

  const clearAllFilters = () => {
    setFilterEventOverride(null);
    setFilterPriority('all');
    setFilterStatus('all');
    setFilterPerson('all');
    setFilterTeam('all');
    setFilterHall('all');
    setFilterDueDate('all');
    setTaskSearch('');
  };

  const kanbanColumns: { id: TaskStatus; label: string }[] = [
    { id: 'backlog', label: 'Queued' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'awaiting_approval', label: 'Awaiting Approval' },
    { id: 'completed', label: 'Completed' },
    { id: 'failed', label: 'Failed / Rejected' },
  ];

  return (
    <div className="space-y-4">
      {/* Header Controls & View Switcher (Default: List View) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Operational Tasks ({filteredTasks.length})
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Track assignments, prerequisite dependencies, approvals, and completion sign-off.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Tabs
            variant="segmented"
            size="sm"
            ariaLabel="Task view mode"
            value={viewMode}
            onChange={(id) => setViewMode(id as 'list' | 'kanban')}
            items={[
              { id: 'list', label: 'List', icon: <LayoutList className="h-3.5 w-3.5" /> },
              { id: 'kanban', label: 'Kanban', icon: <Kanban className="h-3.5 w-3.5" /> },
            ]}
          />

          <Button
            variant="primary"
            size="sm"
            onClick={openAddTaskDialog}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            New Task
          </Button>
        </div>
      </div>

      {/* Search + 7 Filters */}
      <SearchFilterBar
        searchValue={taskSearch}
        onSearchChange={setTaskSearch}
        placeholder="Search task title, description, assignee, hall..."
        ariaLabel="Search tasks"
        resultCount={filteredTasks.length}
        onClear={clearAllFilters}
        filters={
          <>
            <Select
              aria-label="Filter by Event"
              value={filterEventId}
              onChange={(e) => setFilterEventOverride(e.target.value)}
              containerClassName="w-40"
            >
              <option value="all">All Events</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Priority"
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as 'all' | TaskPriority)}
              containerClassName="w-32"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>

            <Select
              aria-label="Filter by Status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
              containerClassName="w-36"
            >
              <option value="all">All Statuses</option>
              <option value="backlog">Queued</option>
              <option value="in_progress">In Progress</option>
              <option value="awaiting_approval">Awaiting Approval</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed / Rejected</option>
            </Select>

            <Select
              aria-label="Filter by Assignee"
              value={filterPerson}
              onChange={(e) => setFilterPerson(e.target.value)}
              containerClassName="w-36"
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned</option>
              {scopedVolunteers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Team"
              value={filterTeam}
              onChange={(e) => setFilterTeam(e.target.value)}
              containerClassName="w-32"
            >
              <option value="all">All Teams</option>
              {uniqueTeams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Hall"
              value={filterHall}
              onChange={(e) => setFilterHall(e.target.value)}
              containerClassName="w-36"
            >
              <option value="all">All Halls</option>
              {uniqueHalls.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Due Date"
              value={filterDueDate}
              onChange={(e) =>
                setFilterDueDate(e.target.value as 'all' | 'overdue' | 'has_due' | 'no_due')
              }
              containerClassName="w-36"
            >
              <option value="all">All Due Dates</option>
              <option value="overdue">Overdue Only</option>
              <option value="has_due">Has Due Date</option>
              <option value="no_due">No Due Date</option>
            </Select>
          </>
        }
      />

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          title="No tasks match current filters"
          description="Try resetting one of your filters or create a new task."
          action={
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                Reset Filters
              </Button>
              <Button variant="primary" size="sm" onClick={openAddTaskDialog}>
                New Task
              </Button>
            </div>
          }
        />
      ) : viewMode === 'list' ? (
        /* Default List View (Table) */
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Task</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Hall / Team</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead align="right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTasks.map((task) => {
              const depTasks = (task.dependsOn || [])
                .map((id) => tasks.find((t) => t.id === id))
                .filter((d): d is Task => Boolean(d));
              const hasBlockedDep = depTasks.some(
                (d) => d.status !== 'completed' && d.lifecycleState !== 'succeeded'
              );
              const overdue = isTaskOverdue(task);
              const statusMeta = TASK_STATUS_META[task.status];
              const taskProjVolunteers =
                projects.find((p) => p.id === task.projectId)?.volunteers || scopedVolunteers;

              return (
                <TableRow key={task.id}>
                  <TableCell className="max-w-[300px]">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-[13px] font-semibold leading-snug"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {task.title}
                        </span>
                        {task.completionVerified && (
                          <Badge variant="success" size="sm">
                            <ShieldCheck className="h-3 w-3" />
                            <span>Verified</span>
                          </Badge>
                        )}
                      </div>
                      <p
                        className="text-xs line-clamp-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {task.description}
                      </p>
                      {depTasks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <Link2 className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
                          {depTasks.map((dep) => {
                            const depDone = dep.status === 'completed';
                            return (
                              <Badge
                                key={dep.id}
                                variant={depDone ? 'success' : 'warning'}
                                size="sm"
                              >
                                {depDone ? 'Done' : 'Blocked'}: {dep.title.slice(0, 28)}
                              </Badge>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant={PRIORITY_BADGE[task.priority]} size="sm" className="uppercase">
                      {task.priority}
                    </Badge>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-col gap-1.5 min-w-[145px]">
                      <StatusIndicator status={statusMeta.tone} label={statusMeta.label} />
                      <Select
                        aria-label={`Update status for ${task.title}`}
                        value={task.status}
                        onChange={(e) => {
                          const next = e.target.value as TaskStatus;
                          updateTaskStatus(task.id, next);
                          toast({
                            title: 'Status updated',
                            description: `${task.title} → ${TASK_STATUS_META[next].label}`,
                          });
                        }}
                        className="h-7 text-[11px]"
                      >
                        <option value="backlog">Queued</option>
                        <option value="in_progress">In Progress</option>
                        <option value="awaiting_approval">Awaiting Approval</option>
                        <option value="completed">Completed</option>
                        <option value="failed">Failed / Rejected</option>
                      </Select>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      {task.hall && (
                        <div
                          className="flex items-center gap-1 font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <MapPin
                            className="h-3 w-3 flex-shrink-0"
                            style={{ color: 'var(--accent)' }}
                          />
                          <span className="truncate max-w-[140px]">{task.hall}</span>
                        </div>
                      )}
                      {task.assignedTeam && (
                        <div style={{ color: 'var(--text-secondary)' }}>{task.assignedTeam}</div>
                      )}
                      {filterEventId === 'all' && (
                        <div
                          className="text-[11px] truncate max-w-[150px]"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {task.projectTitle}
                        </div>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <Select
                      aria-label={`Assign person for ${task.title}`}
                      value={task.assignedPersonId || ''}
                      onChange={(e) => handleReassignTaskPerson(task, e.target.value)}
                      className="h-8 text-xs min-w-[145px]"
                    >
                      <option value="">Unassigned</option>
                      {taskProjVolunteers.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.team})
                        </option>
                      ))}
                    </Select>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {task.dueDate ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-mono"
                          style={{
                            color: overdue ? 'var(--status-danger)' : 'var(--text-secondary)',
                          }}
                        >
                          <Clock className="h-3 w-3 flex-shrink-0" />
                          <span>{task.dueDate}</span>
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                          —
                        </span>
                      )}
                      {overdue && (
                        <Badge variant="danger" size="sm">
                          Overdue
                        </Badge>
                      )}
                    </div>
                  </TableCell>

                  <TableCell align="right">
                    <div className="flex items-center justify-end gap-1.5">
                      {task.status === 'awaiting_approval' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onReviewApproval(task)}
                          leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                        >
                          Review
                        </Button>
                      )}

                      {!task.completionVerified && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={hasBlockedDep}
                          onClick={() => {
                            verifyTaskCompletion(task.id, 'Event Director');
                            toast({
                              title: 'Task verified',
                              description: `"${task.title}" marked completed and verified.`,
                              variant: 'success',
                            });
                          }}
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          title={
                            hasBlockedDep
                              ? 'Complete prerequisite dependencies first'
                              : 'Mark completed & verify sign-off'
                          }
                        >
                          Verify
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onInspectExecution(task)}
                      >
                        Logs
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        /* Optional Kanban View */
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5 items-start">
          {kanbanColumns.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const isApprovalCol = col.id === 'awaiting_approval';

            return (
              <div
                key={col.id}
                className="flex flex-col rounded-[12px] p-3 min-h-[420px]"
                style={{
                  background: isApprovalCol ? 'var(--status-warning-bg)' : 'var(--bg-surface-0)',
                  border: `1px solid ${
                    isApprovalCol ? 'var(--status-warning-border)' : 'var(--border-default)'
                  }`,
                }}
              >
                <div
                  className="flex items-center justify-between pb-2.5 mb-2.5"
                  style={{ borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <StatusIndicator
                    status={TASK_STATUS_META[col.id].tone}
                    label={col.label}
                  />
                  <Badge
                    variant={isApprovalCol && colTasks.length > 0 ? 'warning' : 'neutral'}
                    size="sm"
                  >
                    {colTasks.length}
                  </Badge>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-0.5">
                  {colTasks.length === 0 ? (
                    <div
                      className="py-10 text-center text-xs"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      No tasks in this lane
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <TaskItemCard
                        key={task.id}
                        task={task}
                        onReviewApproval={onReviewApproval}
                        onInspectExecution={onInspectExecution}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Dialog */}
      <Dialog
        open={showAddTask}
        onClose={() => setShowAddTask(false)}
        title="Create & Assign Operational Task"
        description="Assign an action to a team, volunteer, hall, and optional prerequisite dependencies."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAddTask(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-board-task-form" variant="primary" size="sm">
              Create Task
            </Button>
          </>
        }
      >
        <form id="create-board-task-form" onSubmit={handleCreateTask} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Task Title"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g. Swap Hall B HDMI 2.1 matrix splitter"
              />
            </div>

            <div className="sm:col-span-2">
              <Textarea
                label="Instructions"
                rows={2}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder="Actionable instructions and hall requirements..."
              />
            </div>

            <Select
              label="Event"
              value={taskProjectId}
              onChange={(e) => {
                setTaskProjectId(e.target.value);
                setTaskPersonId('');
                setTaskHall('');
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>

            <Select
              label="Priority"
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>

            <Select
              label="Assign Person"
              value={taskPersonId}
              onChange={(e) => {
                setTaskPersonId(e.target.value);
                const v = formVolunteers.find((item) => item.id === e.target.value);
                if (v) {
                  setTaskTeam(v.team);
                  setTaskHall(v.assignedHall);
                }
              }}
            >
              <option value="">Unassigned (Team Pool)</option>
              {formVolunteers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.team} • {v.availability})
                </option>
              ))}
            </Select>

            <Select
              label="Team"
              value={taskTeam}
              onChange={(e) => setTaskTeam(e.target.value)}
            >
              {uniqueTeams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>

            <Select
              label="Hall / Zone"
              value={taskHall}
              onChange={(e) => setTaskHall(e.target.value)}
            >
              <option value="">General Venue</option>
              {formHalls.map((h) => (
                <option key={h.id} value={h.name}>
                  {h.name}
                </option>
              ))}
            </Select>

            <Input
              label="Due Date / Time"
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
              placeholder="e.g. 2026-12-27 14:00 or Day 1 • 02:00 PM"
            />

            <Select
              label="Coordinating Agent"
              value={taskAgentId}
              onChange={(e) => setTaskAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.avatar} {a.name}
                </option>
              ))}
            </Select>

            <div className="flex items-center gap-2 pt-5">
              <input
                id="vol-task-approval"
                type="checkbox"
                checked={taskRequiresApproval}
                onChange={(e) => setTaskRequiresApproval(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <label
                htmlFor="vol-task-approval"
                className="text-xs cursor-pointer font-medium"
                style={{ color: 'var(--text-primary)' }}
              >
                Require supervisor approval gate
              </label>
            </div>
          </div>

          {scopedTasks.length > 0 && (
            <Card padding="sm" className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Prerequisite Dependencies (optional)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {scopedTasks.slice(0, 12).map((pt) => {
                  const selected = taskDependsOn.includes(pt.id);
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => toggleDependencySelection(pt.id)}
                      className="text-[11px] px-2.5 py-1 rounded-[6px] transition-default cursor-pointer"
                      style={{
                        background: selected ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                        border: `1px solid ${
                          selected ? 'var(--accent-border)' : 'var(--border-subtle)'
                        }`,
                        color: selected ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {selected ? 'Selected: ' : ''}
                      {pt.title.slice(0, 38)}
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </form>
      </Dialog>
    </div>
  );
}
