'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Incident, IncidentStatus } from '@/lib/types';
import { getProjectIncidents } from '@/lib/selectors';
import { VoiceIntelligencePanel } from '../voice-command/WorkflowPlanner';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  Dialog,
  Drawer,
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
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Plus,
  Mic,
  MapPin,
  Clock,
  UserCheck,
  CheckCircle2,
  MessageSquare,
  Paperclip,
  ShieldCheck,
  Calendar,
  History,
  FileText,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';

const INCIDENT_LIFECYCLE: IncidentStatus[] = [
  'REPORTED',
  'TRIAGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'VERIFIED',
];

const STATUS_META: Record<IncidentStatus, { label: string; tone: BadgeVariant }> = {
  REPORTED: { label: 'Reported', tone: 'danger' },
  TRIAGED: { label: 'Triaged', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'warning' },
  IN_PROGRESS: { label: 'In Progress', tone: 'warning' },
  RESOLVED: { label: 'Resolved', tone: 'accent' },
  VERIFIED: { label: 'Verified', tone: 'success' },
};

const SEVERITY_META: Record<Incident['severity'], { label: string; variant: BadgeVariant }> = {
  critical: { label: 'Critical', variant: 'danger' },
  high: { label: 'High', variant: 'warning' },
  medium: { label: 'Medium', variant: 'info' },
  low: { label: 'Low', variant: 'neutral' },
};

const CATEGORY_LABELS: Record<Incident['category'], string> = {
  av_tech: 'AV & Tech',
  speaker: 'Speaker',
  venue: 'Venue & Facilities',
  vendor: 'Vendor & Logistics',
  crowd_safety: 'Crowd & Safety',
  schedule: 'Schedule Drift',
  other: 'Other',
};

interface IncidentManagerProps {
  externalIncidentId?: string | null;
  onClearExternalIncident?: () => void;
}

export function IncidentManager({
  externalIncidentId,
  onClearExternalIncident,
}: IncidentManagerProps) {
  const {
    incidents,
    projects,
    selectedProjectId,
    createIncident,
    updateIncident,
    transitionIncidentStatus,
    addIncidentComment,
    addIncidentEvidence,
  } = useEchoFrame();
  const { toast } = useToast();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const projectIncidents = useMemo(
    () => getProjectIncidents(incidents, selectedProjectId),
    [incidents, selectedProjectId]
  );

  const [drawerIncidentId, setDrawerIncidentId] = useState<string | null>(null);
  const effectiveDrawerIncidentId = externalIncidentId ?? drawerIncidentId;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | IncidentStatus>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | Incident['severity']>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | Incident['category']>('all');

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [voiceDialogOpen, setVoiceDialogOpen] = useState(false);

  // Resolution modal state (replaces window.prompt)
  const [pendingResolutionTarget, setPendingResolutionTarget] = useState<{
    incidentId: string;
    nextStatus: 'RESOLVED' | 'VERIFIED';
  } | null>(null);
  const [modalResolutionNote, setModalResolutionNote] = useState('');

  // Manual Creation State
  const [newProjectId, setNewProjectId] = useState(activeProject?.id || projects[0]?.id || '');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<Incident['category']>('av_tech');
  const [newSeverity, setNewSeverity] = useState<Incident['severity']>('high');
  const [newHallId, setNewHallId] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newSessionId, setNewSessionId] = useState('');
  const [newPersonId, setNewPersonId] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newEvidence, setNewEvidence] = useState('');

  // Drawer Inspector Inputs
  const [commentInput, setCommentInput] = useState('');
  const [evidenceInput, setEvidenceInput] = useState('');
  const [resolutionInput, setResolutionInput] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');

  const openCreateDialog = () => {
    setNewProjectId(activeProject?.id || projects[0]?.id || '');
    setCreateDialogOpen(true);
  };

  const formProject = projects.find((p) => p.id === newProjectId) || activeProject;
  const formVolunteers = formProject?.volunteers || [];
  const formHalls = formProject?.halls || [];
  const formAgenda = formProject?.agenda || [];

  const filteredIncidents = useMemo(() => {
    const severityOrder: Record<Incident['severity'], number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };
    return projectIncidents
      .filter((inc) => {
        if (filterStatus !== 'all' && inc.status !== filterStatus) return false;
        if (filterSeverity !== 'all' && inc.severity !== filterSeverity) return false;
        if (filterCategory !== 'all' && inc.category !== filterCategory) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const hay = `${inc.id} ${inc.title} ${inc.description} ${inc.location} ${
            inc.projectTitle || ''
          } ${inc.responsiblePersonName || ''} ${inc.relatedSessionTitle || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  }, [projectIncidents, filterStatus, filterSeverity, filterCategory, searchQuery]);

  const selectedIncident = useMemo(
    () =>
      effectiveDrawerIncidentId
        ? incidents.find((i) => i.id === effectiveDrawerIncidentId) || null
        : null,
    [incidents, effectiveDrawerIncidentId]
  );

  const selectedIncidentProject = useMemo(
    () =>
      selectedIncident
        ? projects.find((p) => p.id === selectedIncident.projectId) || activeProject
        : activeProject,
    [selectedIncident, projects, activeProject]
  );

  const selectedVolunteers = selectedIncidentProject?.volunteers || [];

  const getVolunteerTeam = (inc: Incident): string | undefined => {
    if (!inc.responsiblePersonId) return undefined;
    const proj = projects.find((p) => p.id === inc.projectId);
    return proj?.volunteers?.find((v) => v.id === inc.responsiblePersonId)?.team;
  };

  const handleCreateManualIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !formProject) return;

    const hallObj = formHalls.find((h) => h.id === newHallId);
    const sessionObj = formAgenda.find((a) => a.id === newSessionId);
    const volObj = formVolunteers.find((v) => v.id === newPersonId);

    const created = createIncident({
      projectId: formProject.id,
      projectTitle: formProject.title,
      title: newTitle.trim(),
      description: newDesc.trim() || newTitle.trim(),
      category: newCategory,
      severity: newSeverity,
      location: newLocation.trim() || hallObj?.name || formProject.locationOrPlatform || 'Main Venue',
      hallId: hallObj?.id,
      relatedSessionId: sessionObj?.id,
      relatedSessionTitle: sessionObj?.title,
      responsiblePersonId: volObj?.id,
      responsiblePersonName: volObj?.name,
      deadline: newDeadline.trim() || undefined,
      status: volObj ? 'ASSIGNED' : 'REPORTED',
      evidence: newEvidence.trim() ? [newEvidence.trim()] : [],
    });

    setDrawerIncidentId(created.id);
    setNewTitle('');
    setNewDesc('');
    setNewLocation('');
    setNewHallId('');
    setNewSessionId('');
    setNewPersonId('');
    setNewDeadline('');
    setNewEvidence('');
    setCreateDialogOpen(false);

    toast({
      title: 'Incident logged',
      description: `${created.id}: ${created.title}`,
      variant: 'success',
    });
  };

  const handleAssignPerson = (inc: Incident, volId: string) => {
    const vol = selectedVolunteers.find((v) => v.id === volId);
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const shouldAdvance = inc.status === 'REPORTED' || inc.status === 'TRIAGED';

    updateIncident({
      ...inc,
      responsiblePersonId: vol?.id,
      responsiblePersonName: vol?.name,
      status: vol && shouldAdvance ? 'ASSIGNED' : inc.status,
      history: [
        ...inc.history,
        {
          timestamp: now,
          actor: 'Event Director',
          action: vol ? `Assigned to ${vol.name} (${vol.team})` : 'Cleared assignee',
        },
      ],
    });

    toast({
      title: vol ? 'Assignee updated' : 'Assignee cleared',
      description: vol ? `${inc.title} assigned to ${vol.name}.` : `${inc.title} is now unassigned.`,
      variant: 'info',
    });
  };

  const handleSeverityChange = (inc: Incident, nextSeverity: Incident['severity']) => {
    if (inc.severity === nextSeverity) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateIncident({
      ...inc,
      severity: nextSeverity,
      history: [
        ...inc.history,
        {
          timestamp: now,
          actor: 'Event Director',
          action: `Severity changed from ${inc.severity.toUpperCase()} to ${nextSeverity.toUpperCase()}`,
        },
      ],
    });
    toast({
      title: 'Severity updated',
      description: `${inc.id} marked ${nextSeverity.toUpperCase()}.`,
      variant: 'info',
    });
  };

  const handleDeadlineSave = (inc: Incident) => {
    if (!deadlineInput.trim()) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateIncident({
      ...inc,
      deadline: deadlineInput.trim(),
      history: [
        ...inc.history,
        {
          timestamp: now,
          actor: 'Event Director',
          action: `Updated ETA / Deadline to "${deadlineInput.trim()}"`,
        },
      ],
    });
    setDeadlineInput('');
    toast({
      title: 'ETA updated',
      description: `Deadline set to ${deadlineInput.trim()}.`,
      variant: 'success',
    });
  };

  const handleLifecycleTransition = (inc: Incident, nextStatus: IncidentStatus) => {
    if (nextStatus === inc.status) return;
    if (
      (nextStatus === 'RESOLVED' || nextStatus === 'VERIFIED') &&
      !resolutionInput.trim() &&
      !inc.resolutionNotes
    ) {
      setModalResolutionNote('');
      setPendingResolutionTarget({ incidentId: inc.id, nextStatus });
      return;
    }

    const note =
      nextStatus === 'RESOLVED' || nextStatus === 'VERIFIED'
        ? resolutionInput.trim() || inc.resolutionNotes
        : undefined;

    transitionIncidentStatus(inc.id, nextStatus, 'Event Director', note);
    if (nextStatus === 'RESOLVED' || nextStatus === 'VERIFIED') {
      setResolutionInput('');
    }
    toast({
      title: `Incident ${STATUS_META[nextStatus].label}`,
      description: `${inc.id} moved to ${nextStatus}.`,
      variant: nextStatus === 'VERIFIED' || nextStatus === 'RESOLVED' ? 'success' : 'info',
    });
  };

  const handleConfirmResolutionDialog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingResolutionTarget) return;
    const note = modalResolutionNote.trim() || 'Resolved and confirmed on-site.';
    transitionIncidentStatus(
      pendingResolutionTarget.incidentId,
      pendingResolutionTarget.nextStatus,
      'Event Director',
      note
    );
    toast({
      title: `Incident ${STATUS_META[pendingResolutionTarget.nextStatus].label}`,
      description: note,
      variant: 'success',
    });
    setPendingResolutionTarget(null);
    setModalResolutionNote('');
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar + Action Triggers */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search ID, title, hall, assignee, session..."
        ariaLabel="Search incidents"
        resultCount={filteredIncidents.length}
        filters={
          <>
            <Select
              aria-label="Filter incidents by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | IncidentStatus)}
              containerClassName="w-36"
            >
              <option value="all">All Statuses</option>
              {INCIDENT_LIFECYCLE.map((st) => (
                <option key={st} value={st}>
                  {STATUS_META[st].label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter incidents by severity"
              value={filterSeverity}
              onChange={(e) => setFilterSeverity(e.target.value as 'all' | Incident['severity'])}
              containerClassName="w-36"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>

            <Select
              aria-label="Filter incidents by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as 'all' | Incident['category'])}
              containerClassName="w-40"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setVoiceDialogOpen(true)}
              leftIcon={<Mic className="h-3.5 w-3.5" />}
            >
              Voice Report
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreateDialog}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Log Incident
            </Button>
          </div>
        }
      />

      {/* Compact Enterprise Table */}
      {filteredIncidents.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" />}
          title="No incidents match current filters"
          description="Try clearing a status or severity filter, or log a new operational incident."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              Log Incident
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Incident</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Lifecycle</TableHead>
              <TableHead>Hall / Session</TableHead>
              <TableHead>Assigned</TableHead>
              <TableHead>Reported / ETA</TableHead>
              <TableHead align="right">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredIncidents.map((inc) => {
              const sevMeta = SEVERITY_META[inc.severity];
              const statusMeta = STATUS_META[inc.status];
              const team = getVolunteerTeam(inc);
              const isSelected = selectedIncident?.id === inc.id;

              return (
                <TableRow
                  key={inc.id}
                  interactive
                  selected={isSelected}
                  onClick={() => {
                    onClearExternalIncident?.();
                    setDrawerIncidentId(inc.id);
                  }}
                >
                  <TableCell className="max-w-[300px]">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="font-mono text-[11px]"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {inc.id}
                        </span>
                        <Badge variant="neutral" size="sm">
                          {CATEGORY_LABELS[inc.category]}
                        </Badge>
                        {!selectedProjectId && inc.projectTitle && (
                          <span
                            className="text-[11px] truncate max-w-[140px]"
                            style={{ color: 'var(--text-tertiary)' }}
                          >
                            • {inc.projectTitle}
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[13px] font-semibold leading-snug line-clamp-1"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {inc.title}
                      </div>
                      <div
                        className="text-xs line-clamp-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {inc.description}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant={sevMeta.variant} size="sm" dot>
                      {sevMeta.label}
                    </Badge>
                  </TableCell>

                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-col gap-1.5 min-w-[136px]">
                      <StatusIndicator
                        status={statusMeta.tone}
                        label={statusMeta.label}
                        pulse={inc.status === 'REPORTED' || inc.status === 'IN_PROGRESS'}
                      />
                      <Select
                        aria-label={`Change status for ${inc.title}`}
                        value={inc.status}
                        onChange={(e) =>
                          handleLifecycleTransition(inc, e.target.value as IncidentStatus)
                        }
                        className="h-7 text-[11px]"
                      >
                        {INCIDENT_LIFECYCLE.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_META[st].label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <div
                        className="flex items-center gap-1 font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <MapPin className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                        <span className="truncate max-w-[160px]">{inc.location}</span>
                      </div>
                      {inc.relatedSessionTitle && (
                        <div
                          className="text-[11px] truncate max-w-[160px]"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {inc.relatedSessionTitle}
                        </div>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    {inc.responsiblePersonName ? (
                      <div className="space-y-0.5 text-xs">
                        <div
                          className="flex items-center gap-1 font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <UserCheck
                            className="h-3 w-3 flex-shrink-0"
                            style={{ color: 'var(--status-info)' }}
                          />
                          <span>{inc.responsiblePersonName}</span>
                        </div>
                        {team && (
                          <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                            {team}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Badge variant="warning" size="sm">
                        Unassigned
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <div
                        className="flex items-center gap-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Clock className="h-3 w-3 flex-shrink-0" />
                        <span>{inc.createdAt}</span>
                      </div>
                      {inc.deadline && (
                        <div
                          className="text-[11px] font-mono"
                          style={{ color: 'var(--status-warning)' }}
                        >
                          ETA: {inc.deadline}
                        </div>
                      )}
                    </div>
                  </TableCell>

                  <TableCell align="right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearExternalIncident?.();
                        setDrawerIncidentId(inc.id);
                      }}
                      rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                    >
                      Inspect
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* Incident Detail Drawer */}
      <Drawer
        open={Boolean(selectedIncident)}
        onClose={() => {
          onClearExternalIncident?.();
          setDrawerIncidentId(null);
        }}
        widthClassName="w-full max-w-2xl"
        title={
          selectedIncident ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs" style={{ color: 'var(--text-tertiary)' }}>
                  {selectedIncident.id}
                </span>
                <Badge variant={SEVERITY_META[selectedIncident.severity].variant} size="sm" dot>
                  {SEVERITY_META[selectedIncident.severity].label}
                </Badge>
                <StatusIndicator
                  status={STATUS_META[selectedIncident.status].tone}
                  label={STATUS_META[selectedIncident.status].label}
                />
                <Badge variant="neutral" size="sm">
                  {CATEGORY_LABELS[selectedIncident.category]}
                </Badge>
              </div>
              <div className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                {selectedIncident.title}
              </div>
            </div>
          ) : undefined
        }
        description={
          selectedIncident
            ? `${selectedIncident.projectTitle || selectedIncidentProject?.title || 'Event'} • Reported ${selectedIncident.createdAt}`
            : undefined
        }
      >
        {selectedIncident && (
          <div className="space-y-5">
            {/* Description & Voice Transcript */}
            <div className="space-y-2.5">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {selectedIncident.description}
              </p>

              {selectedIncident.sourceTranscript && (
                <div
                  className="rounded-[8px] p-3 text-xs flex items-start gap-2"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Mic
                    className="h-3.5 w-3.5 flex-shrink-0 mt-0.5"
                    style={{ color: 'var(--accent)' }}
                  />
                  <div>
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Source Voice Transcript:{' '}
                    </span>
                    <span className="italic" style={{ color: 'var(--text-secondary)' }}>
                      &ldquo;{selectedIncident.sourceTranscript}&rdquo;
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Lifecycle Stepper */}
            <div className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Lifecycle Stage (Click to transition)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {INCIDENT_LIFECYCLE.map((stage, idx) => {
                  const currentIdx = INCIDENT_LIFECYCLE.indexOf(selectedIncident.status);
                  const isCurrent = selectedIncident.status === stage;
                  const isPassed = idx < currentIdx;

                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => handleLifecycleTransition(selectedIncident, stage)}
                      className="rounded-[8px] px-2.5 py-2 text-xs font-medium transition-default flex items-center justify-between gap-1 cursor-pointer"
                      style={{
                        background: isCurrent
                          ? 'var(--accent-subtle)'
                          : isPassed
                          ? 'var(--status-success-bg)'
                          : 'var(--bg-surface-0)',
                        color: isCurrent
                          ? 'var(--accent)'
                          : isPassed
                          ? 'var(--status-success)'
                          : 'var(--text-secondary)',
                        border: `1px solid ${
                          isCurrent
                            ? 'var(--accent-border)'
                            : isPassed
                            ? 'var(--status-success-border)'
                            : 'var(--border-subtle)'
                        }`,
                      }}
                    >
                      <span>{STATUS_META[stage].label}</span>
                      {isPassed && <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editable Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Severity"
                value={selectedIncident.severity}
                onChange={(e) =>
                  handleSeverityChange(selectedIncident, e.target.value as Incident['severity'])
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </Select>

              <Select
                label="Assigned Person / Team"
                value={selectedIncident.responsiblePersonId || ''}
                onChange={(e) => handleAssignPerson(selectedIncident, e.target.value)}
              >
                <option value="">Unassigned</option>
                {selectedVolunteers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.team} • {v.availability})
                  </option>
                ))}
              </Select>

              <Card padding="sm">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  Hall / Location
                </div>
                <div
                  className="text-xs font-medium flex items-center gap-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <MapPin className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>{selectedIncident.location}</span>
                </div>
              </Card>

              <Card padding="sm">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  Related Session
                </div>
                <div
                  className="text-xs font-medium flex items-center gap-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Calendar
                    className="h-3.5 w-3.5 flex-shrink-0"
                    style={{ color: 'var(--status-info)' }}
                  />
                  <span>{selectedIncident.relatedSessionTitle || 'General Venue Operations'}</span>
                </div>
              </Card>

              <div className="sm:col-span-2">
                <Card padding="sm">
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      Deadline / ETA
                    </span>
                    <span className="text-xs font-mono" style={{ color: 'var(--status-warning)' }}>
                      {selectedIncident.deadline || 'No ETA set'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={deadlineInput}
                      onChange={(e) => setDeadlineInput(e.target.value)}
                      placeholder="e.g. Day 1 • 02:15 PM (20 mins)"
                      containerClassName="flex-1"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!deadlineInput.trim()}
                      onClick={() => handleDeadlineSave(selectedIncident)}
                    >
                      Set ETA
                    </Button>
                  </div>
                </Card>
              </div>
            </div>

            {/* Resolution Notes & Verification */}
            <Card padding="sm" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <FileText className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                  <span>Resolution Notes &amp; Verification</span>
                </div>
                {selectedIncident.status === 'VERIFIED' && (
                  <Badge variant="success" size="sm">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Verified Closed</span>
                  </Badge>
                )}
              </div>

              {selectedIncident.resolutionNotes && (
                <div
                  className="rounded-[8px] p-2.5 text-xs"
                  style={{
                    background: 'var(--status-success-bg)',
                    border: '1px solid var(--status-success-border)',
                    color: 'var(--status-success)',
                  }}
                >
                  {selectedIncident.resolutionNotes}
                </div>
              )}

              <Textarea
                rows={2}
                value={resolutionInput}
                onChange={(e) => setResolutionInput(e.target.value)}
                placeholder="Enter resolution summary or root-cause fix..."
              />

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleLifecycleTransition(selectedIncident, 'RESOLVED')}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                >
                  Mark Resolved
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleLifecycleTransition(selectedIncident, 'VERIFIED')}
                  leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                >
                  Verify Resolution
                </Button>
              </div>
            </Card>

            {/* Evidence List */}
            <div className="space-y-2.5">
              <div
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>Evidence &amp; Attachments ({selectedIncident.evidence.length})</span>
              </div>

              {selectedIncident.evidence.length > 0 ? (
                <ul className="space-y-1.5">
                  {selectedIncident.evidence.map((ev, idx) => (
                    <li
                      key={idx}
                      className="text-xs px-3 py-2 rounded-[8px] break-all"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {ev}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                  No evidence logged yet.
                </p>
              )}

              <div className="flex gap-2">
                <Input
                  value={evidenceInput}
                  onChange={(e) => setEvidenceInput(e.target.value)}
                  placeholder="Add evidence note, photo URL, or diagnostic snippet..."
                  containerClassName="flex-1"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!evidenceInput.trim()}
                  onClick={() => {
                    addIncidentEvidence(selectedIncident.id, evidenceInput.trim(), 'Event Director');
                    setEvidenceInput('');
                    toast({ title: 'Evidence attached', variant: 'success' });
                  }}
                >
                  Add Evidence
                </Button>
              </div>
            </div>

            {/* Comments & Activity History */}
            <div className="space-y-2.5">
              <div
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                <History className="h-3.5 w-3.5" />
                <span>Comments &amp; Activity History ({selectedIncident.history.length})</span>
              </div>

              <div className="flex gap-2">
                <Input
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Add operational comment or field update..."
                  containerClassName="flex-1"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!commentInput.trim()}
                  leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                  onClick={() => {
                    addIncidentComment(selectedIncident.id, 'Event Director', commentInput.trim());
                    setCommentInput('');
                    toast({ title: 'Comment added', variant: 'info' });
                  }}
                >
                  Comment
                </Button>
              </div>

              <div
                className="space-y-2 max-h-56 overflow-y-auto p-3 rounded-[10px]"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {[...selectedIncident.history].reverse().map((h, i) => (
                  <div
                    key={i}
                    className="text-xs flex items-start gap-2.5 pb-2 last:pb-0"
                    style={{
                      borderBottom:
                        i === selectedIncident.history.length - 1
                          ? 'none'
                          : '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      className="font-mono text-[11px] shrink-0 mt-0.5"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      {h.timestamp}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {h.actor}
                      </span>{' '}
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        {h.action}
                      </span>
                      {h.details && (
                        <p className="mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {h.details}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Manual Incident Creation Dialog */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        title="Log New Operational Incident"
        description="Record an on-site or schedule issue with severity, location, owner, and evidence."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-incident-form" variant="primary" size="sm">
              Create Incident
            </Button>
          </>
        }
      >
        <form
          id="create-incident-form"
          onSubmit={handleCreateManualIncident}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <div className="sm:col-span-2">
            <Input
              label="Incident Title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Hall B HDMI Matrix Splitter Flicker"
            />
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Description"
              required
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Describe symptoms, operational impact, and immediate requirements..."
            />
          </div>

          <Select
            label="Event"
            value={newProjectId}
            onChange={(e) => {
              setNewProjectId(e.target.value);
              setNewHallId('');
              setNewSessionId('');
              setNewPersonId('');
            }}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>

          <Select
            label="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as Incident['category'])}
          >
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>

          <Select
            label="Severity"
            value={newSeverity}
            onChange={(e) => setNewSeverity(e.target.value as Incident['severity'])}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </Select>

          <Select
            label="Hall"
            value={newHallId}
            onChange={(e) => {
              setNewHallId(e.target.value);
              const h = formHalls.find((item) => item.id === e.target.value);
              if (h && !newLocation) setNewLocation(`${h.name} — ${h.zone}`);
            }}
          >
            <option value="">Select Hall (optional)</option>
            {formHalls.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>

          <Input
            label="Location / Zone Detail"
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
            placeholder="e.g. Hall B — AV Booth"
          />

          <Select
            label="Related Session"
            value={newSessionId}
            onChange={(e) => setNewSessionId(e.target.value)}
          >
            <option value="">None / General Venue</option>
            {formAgenda.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.time} — {ag.title}
              </option>
            ))}
          </Select>

          <Select
            label="Assign Responsible Person"
            value={newPersonId}
            onChange={(e) => setNewPersonId(e.target.value)}
          >
            <option value="">Unassigned (REPORTED)</option>
            {formVolunteers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} — {v.role} ({v.availability})
              </option>
            ))}
          </Select>

          <Input
            label="Deadline / ETA"
            value={newDeadline}
            onChange={(e) => setNewDeadline(e.target.value)}
            placeholder="e.g. Day 1 • 02:15 PM (20 mins)"
          />

          <div className="sm:col-span-2">
            <Input
              label="Initial Evidence / Reference Link"
              value={newEvidence}
              onChange={(e) => setNewEvidence(e.target.value)}
              placeholder="e.g. Photo URL, diagnostic log, or booth note"
            />
          </div>
        </form>
      </Dialog>

      {/* Voice Report Dialog */}
      <Dialog
        open={voiceDialogOpen}
        onClose={() => setVoiceDialogOpen(false)}
        title="Voice Incident & Operations Report"
        description="Record or type a multilingual report to analyze entities, detect conflicts, and stage an operational proposal."
        size="xl"
      >
        <VoiceIntelligencePanel
          compact
          onProposalApproved={() => {
            setVoiceDialogOpen(false);
            toast({
              title: 'Voice report applied',
              description: 'Operational proposal approved and synced.',
              variant: 'success',
            });
          }}
        />
      </Dialog>

      {/* Resolution Note Dialog (replaces window.prompt) */}
      <Dialog
        open={Boolean(pendingResolutionTarget)}
        onClose={() => setPendingResolutionTarget(null)}
        title={
          pendingResolutionTarget?.nextStatus === 'VERIFIED'
            ? 'Verify Incident Resolution'
            : 'Resolve Incident'
        }
        description="Provide resolution notes before closing or verifying this incident."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPendingResolutionTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="resolution-note-form" variant="primary" size="sm">
              Confirm {pendingResolutionTarget?.nextStatus === 'VERIFIED' ? 'Verification' : 'Resolution'}
            </Button>
          </>
        }
      >
        <form id="resolution-note-form" onSubmit={handleConfirmResolutionDialog}>
          <Textarea
            label="Resolution Notes"
            required
            rows={3}
            value={modalResolutionNote}
            onChange={(e) => setModalResolutionNote(e.target.value)}
            placeholder="Summarize root cause, fix applied, and verification check..."
          />
        </form>
      </Dialog>
    </div>
  );
}
