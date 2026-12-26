'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Incident, IncidentStatus } from '@/lib/types';
import { VoiceIntelligencePanel } from '../voice-command/WorkflowPlanner';
import {
  AlertTriangle,
  Plus,
  Mic,
  Search,
  MapPin,
  Clock,
  UserCheck,
  CheckCircle2,
  MessageSquare,
  Paperclip,
  ShieldCheck,
  X,
  Calendar,
  History,
  FileText,
} from 'lucide-react';

const INCIDENT_LIFECYCLE: IncidentStatus[] = [
  'REPORTED',
  'TRIAGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'VERIFIED',
];

const CATEGORY_LABELS: Record<Incident['category'], string> = {
  av_tech: 'AV & Tech',
  speaker: 'Speaker',
  venue: 'Venue & Facilities',
  vendor: 'Vendor & Logistics',
  crowd_safety: 'Crowd & Safety',
  schedule: 'Schedule Drift',
  other: 'Other',
};

function getSeverityBadgeClass(sev: Incident['severity']): string {
  switch (sev) {
    case 'critical':
      return 'badge-error';
    case 'high':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

function getStatusBadgeClass(status: IncidentStatus): string {
  switch (status) {
    case 'VERIFIED':
    case 'RESOLVED':
      return 'badge-accent';
    case 'IN_PROGRESS':
    case 'ASSIGNED':
      return 'badge-warning';
    case 'TRIAGED':
      return 'badge-neutral';
    case 'REPORTED':
    default:
      return 'badge-error';
  }
}

export function IncidentManager() {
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

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const projectIncidents = useMemo(
    () =>
      incidents.filter((inc) => !selectedProjectId || inc.projectId === selectedProjectId),
    [incidents, selectedProjectId]
  );

  const volunteers = activeProject?.volunteers || [];
  const halls = activeProject?.halls || [];
  const agenda = activeProject?.agenda || [];

  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    projectIncidents[0]?.id || null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | IncidentStatus>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | Incident['severity']>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | Incident['category']>('all');

  const [createMode, setCreateMode] = useState<'none' | 'manual' | 'voice'>('none');

  // Manual Creation State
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

  // Inspector Inputs
  const [commentInput, setCommentInput] = useState('');
  const [evidenceInput, setEvidenceInput] = useState('');
  const [resolutionInput, setResolutionInput] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');

  const filteredIncidents = useMemo(() => {
    return projectIncidents.filter((inc) => {
      if (filterStatus !== 'all' && inc.status !== filterStatus) return false;
      if (filterSeverity !== 'all' && inc.severity !== filterSeverity) return false;
      if (filterCategory !== 'all' && inc.category !== filterCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${inc.id} ${inc.title} ${inc.description} ${inc.location} ${inc.responsiblePersonName || ''} ${inc.relatedSessionTitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectIncidents, filterStatus, filterSeverity, filterCategory, searchQuery]);

  const selectedIncident =
    filteredIncidents.find((i) => i.id === selectedIncidentId) ||
    projectIncidents.find((i) => i.id === selectedIncidentId) ||
    filteredIncidents[0] ||
    null;

  const stats = useMemo(() => {
    const open = projectIncidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'VERIFIED').length;
    const criticalHigh = projectIncidents.filter(
      (i) => (i.severity === 'critical' || i.severity === 'high') && i.status !== 'VERIFIED'
    ).length;
    const resolvedVerified = projectIncidents.filter(
      (i) => i.status === 'RESOLVED' || i.status === 'VERIFIED'
    ).length;
    return { total: projectIncidents.length, open, criticalHigh, resolvedVerified };
  }, [projectIncidents]);

  const handleCreateManualIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !activeProject) return;

    const hallObj = halls.find((h) => h.id === newHallId);
    const sessionObj = agenda.find((a) => a.id === newSessionId);
    const volObj = volunteers.find((v) => v.id === newPersonId);

    const created = createIncident({
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      title: newTitle.trim(),
      description: newDesc.trim() || newTitle.trim(),
      category: newCategory,
      severity: newSeverity,
      location: newLocation.trim() || hallObj?.name || 'Main Venue',
      hallId: hallObj?.id,
      relatedSessionId: sessionObj?.id,
      relatedSessionTitle: sessionObj?.title,
      responsiblePersonId: volObj?.id,
      responsiblePersonName: volObj?.name,
      deadline: newDeadline.trim() || undefined,
      status: volObj ? 'ASSIGNED' : 'REPORTED',
      evidence: newEvidence.trim() ? [newEvidence.trim()] : [],
    });

    setSelectedIncidentId(created.id);
    setNewTitle('');
    setNewDesc('');
    setNewLocation('');
    setNewHallId('');
    setNewSessionId('');
    setNewPersonId('');
    setNewDeadline('');
    setNewEvidence('');
    setCreateMode('none');
  };

  const handleAssignPerson = (inc: Incident, volId: string) => {
    const vol = volunteers.find((v) => v.id === volId);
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
  };

  return (
    <div className="space-y-4">
      {/* Summary & Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Total Incidents</div>
            <div className="text-lg font-bold text-white mt-0.5">{stats.total}</div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Open Active</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">{stats.open}</div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">High / Critical</div>
            <div className="text-lg font-bold text-red-400 mt-0.5">{stats.criticalHigh}</div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Resolved &amp; Verified</div>
            <div className="text-lg font-bold mt-0.5" style={{ color: 'var(--accent)' }}>
              {stats.resolvedVerified}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setCreateMode(createMode === 'voice' ? 'none' : 'voice')}
            className={createMode === 'voice' ? 'btn-primary' : 'btn-secondary'}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Voice Report (Sarvam STT)</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateMode(createMode === 'manual' ? 'none' : 'manual')}
            className={createMode === 'manual' ? 'btn-primary' : 'btn-secondary'}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Manual Incident</span>
          </button>
        </div>
      </div>

      {/* Voice Operations Report Panel (6.3 + 7.1-7.3) */}
      {createMode === 'voice' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              Multilingual Voice-Based Operations &amp; Incident Reporting
            </span>
            <button
              type="button"
              onClick={() => setCreateMode('none')}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>
          <VoiceIntelligencePanel
            compact
            onProposalApproved={() => {
              setCreateMode('none');
            }}
          />
        </div>
      )}

      {/* Manual Incident Form */}
      {createMode === 'manual' && (
        <form
          onSubmit={handleCreateManualIncident}
          className="rounded-xl p-5 space-y-3.5"
          style={{
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Log New Operational Incident</h3>
            <button
              type="button"
              onClick={() => setCreateMode('none')}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Incident Title *</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Hall B HDMI Matrix Splitter Flicker"
                className="input-field text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Description *</label>
              <textarea
                rows={2}
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Describe symptoms, operational impact, and immediate requirements..."
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as Incident['category'])}
                className="input-field text-xs"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Severity</label>
              <select
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as Incident['severity'])}
                className="input-field text-xs"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Hall</label>
              <select
                value={newHallId}
                onChange={(e) => {
                  setNewHallId(e.target.value);
                  const h = halls.find((item) => item.id === e.target.value);
                  if (h && !newLocation) setNewLocation(`${h.name} — ${h.zone}`);
                }}
                className="input-field text-xs"
              >
                <option value="">Select Hall (optional)</option>
                {halls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Location / Zone Detail</label>
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="e.g. Hall B — AV Booth"
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Related Session</label>
              <select
                value={newSessionId}
                onChange={(e) => setNewSessionId(e.target.value)}
                className="input-field text-xs"
              >
                <option value="">None / General Venue</option>
                {agenda.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.time} — {ag.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Assign Responsible Person</label>
              <select
                value={newPersonId}
                onChange={(e) => setNewPersonId(e.target.value)}
                className="input-field text-xs"
              >
                <option value="">Unassigned (REPORTED)</option>
                {volunteers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.role} ({v.availability})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Deadline / ETA</label>
              <input
                type="text"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                placeholder="e.g. Day 1 • 02:15 PM (20 mins)"
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-300 block mb-1">Initial Evidence / Link</label>
              <input
                type="text"
                value={newEvidence}
                onChange={(e) => setNewEvidence(e.target.value)}
                placeholder="e.g. Photo URL, diagnostic log, or booth note"
                className="input-field text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateMode('none')} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs">
              Create Incident
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div
        className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, title, hall, person, session..."
            className="input-field pl-8 py-1.5 text-xs"
          />
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | IncidentStatus)}
          className="input-field w-auto py-1.5 px-2.5 text-xs"
        >
          <option value="all">All Statuses</option>
          {INCIDENT_LIFECYCLE.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          value={filterSeverity}
          onChange={(e) => setFilterSeverity(e.target.value as 'all' | Incident['severity'])}
          className="input-field w-auto py-1.5 px-2.5 text-xs"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value as 'all' | Incident['category'])}
          className="input-field w-auto py-1.5 px-2.5 text-xs"
        >
          <option value="all">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Incident List */}
        <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
          {filteredIncidents.length === 0 ? (
            <div className="surface-1 rounded-xl p-8 text-center text-xs text-zinc-400">
              No incidents match your current filters.
            </div>
          ) : (
            filteredIncidents.map((inc) => {
              const isSelected = selectedIncident?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className="w-full text-left rounded-xl p-3.5 transition-all space-y-2"
                  style={{
                    background: isSelected ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                    border: `1px solid ${isSelected ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                    boxShadow: isSelected ? 'var(--shadow-accent)' : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-zinc-400">{inc.id}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={`badge ${getSeverityBadgeClass(inc.severity)} uppercase`} style={{ fontSize: '9px' }}>
                        {inc.severity}
                      </span>
                      <span className={`badge ${getStatusBadgeClass(inc.status)}`} style={{ fontSize: '9px' }}>
                        {inc.status}
                      </span>
                    </div>
                  </div>

                  <h4 className="text-xs font-semibold text-white leading-snug">{inc.title}</h4>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-400">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      {inc.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <UserCheck className="h-3 w-3 text-blue-400" />
                      {inc.responsiblePersonName || 'Unassigned'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-zinc-500" />
                      {inc.createdAt}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Incident Lifecycle & Details Inspector */}
        <div className="lg:col-span-7">
          {!selectedIncident ? (
            <div className="surface-1 rounded-xl p-10 text-center text-xs text-zinc-400">
              Select an incident to inspect lifecycle, evidence, and resolution controls.
            </div>
          ) : (
            <div
              className="rounded-xl p-5 space-y-5"
              style={{
                background: 'var(--bg-surface-1)',
                border: '1px solid var(--border-default)',
              }}
            >
              {/* Header */}
              <div className="space-y-2 pb-4" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
                      {selectedIncident.id}
                    </span>
                    <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                      {CATEGORY_LABELS[selectedIncident.category]}
                    </span>
                    <span className={`badge ${getStatusBadgeClass(selectedIncident.status)}`} style={{ fontSize: '10px' }}>
                      {selectedIncident.status}
                    </span>
                  </div>

                  <span className="text-[11px] text-zinc-400">Created: {selectedIncident.createdAt}</span>
                </div>

                <h2 className="text-base font-semibold text-white">{selectedIncident.title}</h2>
                <p className="text-xs text-zinc-300 leading-relaxed">{selectedIncident.description}</p>

                {selectedIncident.sourceTranscript && (
                  <div
                    className="rounded-md p-2.5 text-[11px] flex items-start gap-2"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Mic className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-zinc-400 font-medium">Source Voice Transcript: </span>
                      <span className="text-zinc-200 italic">&ldquo;{selectedIncident.sourceTranscript}&rdquo;</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Lifecycle Stepper */}
              <div className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Incident Lifecycle (Click stage to transition)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {INCIDENT_LIFECYCLE.map((stage, idx) => {
                    const currentIdx = INCIDENT_LIFECYCLE.indexOf(selectedIncident.status);
                    const isCurrent = selectedIncident.status === stage;
                    const isPassed = idx < currentIdx;

                    return (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => {
                          if (stage === selectedIncident.status) return;
                          if (stage === 'RESOLVED' && !resolutionInput.trim() && !selectedIncident.resolutionNotes) {
                            const note = prompt('Enter resolution notes before marking RESOLVED:') || 'Issue resolved on-site.';
                            transitionIncidentStatus(selectedIncident.id, stage, 'Event Director', note);
                            return;
                          }
                          transitionIncidentStatus(
                            selectedIncident.id,
                            stage,
                            'Event Director',
                            stage === 'RESOLVED'
                              ? resolutionInput.trim() || selectedIncident.resolutionNotes
                              : undefined
                          );
                        }}
                        className="rounded-md px-2 py-1.5 text-[10px] font-semibold transition-all text-center"
                        style={{
                          background: isCurrent
                            ? 'var(--accent-subtle)'
                            : isPassed
                            ? 'rgba(52, 211, 153, 0.05)'
                            : 'var(--bg-surface-0)',
                          color: isCurrent
                            ? 'var(--accent)'
                            : isPassed
                            ? '#a7f3d0'
                            : 'var(--text-tertiary)',
                          border: `1px solid ${
                            isCurrent
                              ? 'var(--accent-border)'
                              : isPassed
                              ? 'rgba(52, 211, 153, 0.15)'
                              : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        {stage}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Metadata Grid: Severity, Responsible Person, Location, Related Session, Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="surface-0 rounded-lg p-3 space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                    Severity
                  </label>
                  <select
                    value={selectedIncident.severity}
                    onChange={(e) =>
                      handleSeverityChange(selectedIncident, e.target.value as Incident['severity'])
                    }
                    className="input-field py-1 px-2 text-xs"
                  >
                    <option value="low">LOW</option>
                    <option value="medium">MEDIUM</option>
                    <option value="high">HIGH</option>
                    <option value="critical">CRITICAL</option>
                  </select>
                </div>

                <div className="surface-0 rounded-lg p-3 space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                    Responsible Volunteer / Owner
                  </label>
                  <select
                    value={selectedIncident.responsiblePersonId || ''}
                    onChange={(e) => handleAssignPerson(selectedIncident, e.target.value)}
                    className="input-field py-1 px-2 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {volunteers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.team} • {v.availability})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="surface-0 rounded-lg p-3 space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                    Location / Hall
                  </span>
                  <div className="text-xs text-white flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>{selectedIncident.location}</span>
                  </div>
                </div>

                <div className="surface-0 rounded-lg p-3 space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                    Related Session
                  </span>
                  <div className="text-xs text-white flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span>{selectedIncident.relatedSessionTitle || 'General Venue Operations'}</span>
                  </div>
                </div>

                <div className="surface-0 rounded-lg p-3 space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Deadline / ETA
                    </span>
                    <span className="text-xs font-mono text-amber-300">
                      {selectedIncident.deadline || 'No ETA set'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={deadlineInput}
                      onChange={(e) => setDeadlineInput(e.target.value)}
                      placeholder="Update deadline / ETA (e.g. Day 1 • 02:15 PM)..."
                      className="input-field py-1 px-2 text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeadlineSave(selectedIncident)}
                      disabled={!deadlineInput.trim()}
                      className="btn-secondary py-1 px-3 text-xs"
                    >
                      Set ETA
                    </button>
                  </div>
                </div>
              </div>

              {/* Resolution & Verification Section */}
              <div
                className="rounded-lg p-3.5 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <FileText className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Resolution Notes &amp; Verification</span>
                  </div>
                  {selectedIncident.status === 'VERIFIED' && (
                    <span className="badge badge-accent flex items-center gap-1" style={{ fontSize: '10px' }}>
                      <ShieldCheck className="h-3 w-3" /> Verified Closed
                    </span>
                  )}
                </div>

                {selectedIncident.resolutionNotes && (
                  <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded p-2">
                    {selectedIncident.resolutionNotes}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={resolutionInput}
                    onChange={(e) => setResolutionInput(e.target.value)}
                    placeholder="Enter resolution summary / root-cause fix..."
                    className="input-field py-1.5 px-2.5 text-xs flex-1"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const note =
                          resolutionInput.trim() ||
                          selectedIncident.resolutionNotes ||
                          'Resolved on-site by operations team.';
                        transitionIncidentStatus(selectedIncident.id, 'RESOLVED', 'Event Director', note);
                        setResolutionInput('');
                      }}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Resolve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const note =
                          resolutionInput.trim() ||
                          selectedIncident.resolutionNotes ||
                          'Resolution verified by Event Director.';
                        transitionIncidentStatus(selectedIncident.id, 'VERIFIED', 'Event Director', note);
                        setResolutionInput('');
                      }}
                      className="btn-primary text-xs py-1.5 px-3"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Verify Resolution</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Evidence List */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Evidence &amp; Attachments ({selectedIncident.evidence.length})</span>
                </div>

                {selectedIncident.evidence.length > 0 ? (
                  <ul className="space-y-1">
                    {selectedIncident.evidence.map((ev, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-zinc-200 px-2.5 py-1.5 rounded bg-zinc-900/70 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <span className="break-all">{ev}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-zinc-500">No evidence logged yet.</p>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={evidenceInput}
                    onChange={(e) => setEvidenceInput(e.target.value)}
                    placeholder="Add evidence note, photo URL, or diagnostic snippet..."
                    className="input-field py-1.5 px-2.5 text-xs flex-1"
                  />
                  <button
                    type="button"
                    disabled={!evidenceInput.trim()}
                    onClick={() => {
                      addIncidentEvidence(selectedIncident.id, evidenceInput.trim(), 'Event Director');
                      setEvidenceInput('');
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    Add Evidence
                  </button>
                </div>
              </div>

              {/* Activity History & Comments */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  <History className="h-3.5 w-3.5" />
                  <span>Activity History ({selectedIncident.history.length})</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Add operational comment or field update..."
                    className="input-field py-1.5 px-2.5 text-xs flex-1"
                  />
                  <button
                    type="button"
                    disabled={!commentInput.trim()}
                    onClick={() => {
                      addIncidentComment(selectedIncident.id, 'Event Director', commentInput.trim());
                      setCommentInput('');
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Comment</span>
                  </button>
                </div>

                <div
                  className="space-y-1.5 max-h-48 overflow-y-auto p-2.5 rounded-lg"
                  style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
                >
                  {[...selectedIncident.history].reverse().map((h, i) => (
                    <div key={i} className="text-[11px] flex items-start gap-2 pb-1.5 border-b border-zinc-800/60 last:border-none last:pb-0">
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">{h.timestamp}</span>
                      <div>
                        <span className="font-semibold text-white">{h.actor}</span>{' '}
                        <span className="text-emerald-400">{h.action}</span>
                        {h.details && <p className="text-zinc-400 mt-0.5">{h.details}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
