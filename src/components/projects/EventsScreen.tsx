'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { EventLifecycleStatus, Project } from '@/lib/types';
import { detectEventConflicts } from '@/lib/conflict-engine';
import { EventOnboardingWizard } from '@/components/onboarding/EventOnboardingWizard';
import { QrShareDialog } from '@/components/projects/QrShareDialog';
import {
  computeEventHealth,
  deriveEventLifecycleStatus,
  getOpenIncidents,
  isDemoProject,
} from '@/lib/selectors';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  EmptyState,
  SearchFilterBar,
  Select,
  useToast,
} from '@/components/ui';
import {
  Calendar,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Headphones,
  MapPin,
  Megaphone,
  Plus,
  QrCode,
  Sparkles,
  Users,
} from 'lucide-react';

interface EventsScreenProps {
  onSelectProject: (project: Project) => void;
  onOpenCreateModal: () => void;
  onOpenVoiceCampaign: (project: Project) => void;
  onOpenOnboarding?: () => void;
  onOpenQrShare?: (project: Project) => void;
}

function getLifecycleVariant(status: EventLifecycleStatus): BadgeVariant {
  switch (status) {
    case 'Live':
      return 'success';
    case 'Preparing':
      return 'warning';
    case 'Upcoming':
      return 'info';
    default:
      return 'neutral';
  }
}

export function EventsScreen({
  onSelectProject,
  onOpenCreateModal,
  onOpenVoiceCampaign,
  onOpenOnboarding,
  onOpenQrShare,
}: EventsScreenProps) {
  const {
    getVisibleProjectsForUser,
    selectedProjectId,
    setSelectedProjectId,
    tasks,
    incidents,
    setActiveTab,
  } = useEchoFrame();

  const auth = useOptionalAuth();
  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [localOnboardingOpen, setLocalOnboardingOpen] = useState(false);
  const [localQrProject, setLocalQrProject] = useState<Project | null>(null);

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return visibleProjects.filter((proj) => {
      const lifecycle = deriveEventLifecycleStatus(proj);
      if (statusFilter !== 'all' && lifecycle !== statusFilter) return false;
      if (!query) return true;
      return (
        proj.title.toLowerCase().includes(query) ||
        proj.locationOrPlatform.toLowerCase().includes(query) ||
        proj.date.toLowerCase().includes(query) ||
        proj.description.toLowerCase().includes(query)
      );
    });
  }, [visibleProjects, searchQuery, statusFilter]);

  const triggerOnboarding = () => {
    if (onOpenOnboarding) {
      onOpenOnboarding();
    } else {
      setLocalOnboardingOpen(true);
    }
  };

  const triggerQrShare = (project: Project) => {
    if (onOpenQrShare) {
      onOpenQrShare(project);
    } else {
      setLocalQrProject(project);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2
            className="text-lg font-semibold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Events Portfolio
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Select an active workspace, inspect operational health, or launch a new event production.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            onClick={triggerOnboarding}
          >
            Guided Onboarding / Import CSV-JSON
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('operator')}
          >
            Plan Event with AI Operator
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenCreateModal}
          >
            Create Event
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search events by name, venue, or date..."
        ariaLabel="Search events"
        resultCount={filteredProjects.length}
        filters={
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter events by lifecycle status"
            className="h-9 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="Live">Live</option>
            <option value="Preparing">Preparing</option>
            <option value="Upcoming">Upcoming</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </Select>
        }
      />

      {/* Events List */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          title="No events match your filters"
          description="Adjust your search query or create a new event workspace."
          action={
            <Button variant="primary" size="sm" onClick={onOpenCreateModal}>
              Create Event
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const isEvent = project.type === 'event';
            const isSelected = project.id === selectedProjectId;
            const lifecycle = deriveEventLifecycleStatus(project);
            const isDemo = isDemoProject(project);
            const openIncidentsCount = getOpenIncidents(incidents, project.id).length;
            const projectConflicts = detectEventConflicts(project, tasks, incidents);
            const health = computeEventHealth(project, tasks, incidents, projectConflicts);
            const sessionsCount = project.agenda?.length || 0;
            const attendeesCount = isEvent
              ? project.attendees?.length || project.metrics.registeredAttendeesCount || 0
              : project.guests?.length || 0;

            return (
              <Card
                key={project.id}
                padding="md"
                style={{
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-default)',
                }}
              >
                <div className="flex flex-col justify-between h-full gap-4">
                  <div className="space-y-3">
                    {/* Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant={getLifecycleVariant(lifecycle)} size="sm" dot>
                          {lifecycle}
                        </Badge>
                        <Badge variant="neutral" size="sm">
                          {isEvent ? (
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Headphones className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{isEvent ? 'Event' : 'Podcast'}</span>
                        </Badge>
                        {isDemo && (
                          <Badge variant="info" size="sm">
                            Demo
                          </Badge>
                        )}
                      </div>

                      <Badge variant={health.tone} size="sm">
                        {health.label} · {health.score}%
                      </Badge>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3
                        className="text-base font-semibold leading-snug"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {project.title}
                      </h3>
                      <p
                        className="mt-1 text-xs line-clamp-2 leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {project.description}
                      </p>
                    </div>

                    {/* Date & Venue */}
                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                        {project.date}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                        {project.locationOrPlatform}
                      </span>
                    </div>

                    {/* Compact Metrics Grid */}
                    <div
                      className="grid grid-cols-3 gap-2 rounded-[8px] p-2.5 text-center"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          Sessions
                        </div>
                        <div
                          className="text-sm font-semibold tabular-nums"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {sessionsCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {isEvent ? 'Attendees' : 'Guests'}
                        </div>
                        <div
                          className="text-sm font-semibold tabular-nums inline-flex items-center gap-1"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <Users className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                          {attendeesCount.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          Open Incidents
                        </div>
                        <div
                          className="text-sm font-semibold tabular-nums"
                          style={{
                            color:
                              openIncidentsCount > 0
                                ? 'var(--status-danger)'
                                : 'var(--status-success)',
                          }}
                        >
                          {openIncidentsCount}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-3"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant={isSelected ? 'secondary' : 'primary'}
                        size="sm"
                        leftIcon={isSelected ? <CheckCircle2 className="h-3.5 w-3.5" /> : undefined}
                        onClick={() => {
                          setSelectedProjectId(project.id);
                          toast({
                            title: 'Active event switched',
                            description: `Workspace is now focused on ${project.title}.`,
                            variant: 'success',
                          });
                        }}
                      >
                        {isSelected ? 'Active Event' : 'Set Active'}
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => onSelectProject(project)}
                      >
                        Inspect / Edit
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<QrCode className="h-3.5 w-3.5" />}
                        onClick={() => triggerQrShare(project)}
                      >
                        Public Link &amp; QR
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Megaphone className="h-3.5 w-3.5" />}
                        onClick={() => onOpenVoiceCampaign(project)}
                      >
                        Briefings
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setSelectedProjectId(project.id);
                          setActiveTab('operator');
                        }}
                      >
                        Plan
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {localOnboardingOpen && (
        <EventOnboardingWizard
          open={localOnboardingOpen}
          onClose={() => setLocalOnboardingOpen(false)}
        />
      )}

      {localQrProject && (
        <QrShareDialog
          project={localQrProject}
          onClose={() => setLocalQrProject(null)}
        />
      )}
    </div>
  );
}
