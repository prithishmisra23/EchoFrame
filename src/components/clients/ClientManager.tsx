'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { computeBudgetSummary, deriveEventLifecycleStatus } from '@/lib/selectors';
import type { ClientProfile, Project } from '@/lib/types';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Input,
  KpiCard,
  SearchFilterBar,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Building2,
  CalendarRange,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  IndianRupee,
  Link2,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Share2,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';

export type ClientProjectStatus =
  | 'enquiry'
  | 'proposal'
  | 'confirmed'
  | 'in_progress'
  | 'completed';

const STATUS_META: Record<ClientProjectStatus, { label: string; variant: BadgeVariant }> = {
  enquiry: { label: 'Enquiry', variant: 'info' },
  proposal: { label: 'Proposal Sent', variant: 'warning' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  in_progress: { label: 'In Progress', variant: 'accent' },
  completed: { label: 'Completed', variant: 'neutral' },
};

interface ParsedClientDetails {
  projectStatus: ClientProjectStatus;
  quotedTotal?: number;
  invoiceRef?: string;
  eventRequirements: string;
  communicationNotes: string;
  displayTags: string[];
}

const VALID_STATUSES = new Set<ClientProjectStatus>([
  'enquiry',
  'proposal',
  'confirmed',
  'in_progress',
  'completed',
]);

const REQ_MARKER = '[Event Requirements]';
const NOTES_MARKER = '[Communication Notes]';

function parseClientDetails(client: ClientProfile, linkedProjects: Project[]): ParsedClientDetails {
  const rawTags = client.tags || [];
  let projectStatus: ClientProjectStatus | null = null;
  let quotedTotal: number | undefined;
  let invoiceRef: string | undefined;
  const displayTags: string[] = [];

  for (const tag of rawTags) {
    if (tag.startsWith('status:')) {
      const val = tag.slice('status:'.length) as ClientProjectStatus;
      if (VALID_STATUSES.has(val)) {
        projectStatus = val;
        continue;
      }
    }
    if (tag.startsWith('quote:')) {
      const parsed = Number(tag.slice('quote:'.length));
      if (!Number.isNaN(parsed) && parsed >= 0) {
        quotedTotal = parsed;
        continue;
      }
    }
    if (tag.startsWith('invoice:')) {
      const ref = tag.slice('invoice:'.length).trim();
      if (ref) {
        invoiceRef = ref;
        continue;
      }
    }
    displayTags.push(tag);
  }

  if (!projectStatus) {
    if (linkedProjects.some((p) => deriveEventLifecycleStatus(p) === 'Completed')) {
      projectStatus = 'completed';
    } else if (linkedProjects.some((p) => deriveEventLifecycleStatus(p) === 'Live')) {
      projectStatus = 'in_progress';
    } else if (linkedProjects.length > 0) {
      projectStatus = 'confirmed';
    } else {
      projectStatus = 'enquiry';
    }
  }

  const rawNotes = client.notes || '';
  let eventRequirements = '';
  let communicationNotes = rawNotes;

  if (rawNotes.includes(REQ_MARKER)) {
    const reqStart = rawNotes.indexOf(REQ_MARKER) + REQ_MARKER.length;
    const notesIdx = rawNotes.indexOf(NOTES_MARKER);
    if (notesIdx !== -1 && notesIdx > reqStart) {
      eventRequirements = rawNotes.slice(reqStart, notesIdx).trim();
      communicationNotes = rawNotes.slice(notesIdx + NOTES_MARKER.length).trim();
    } else {
      eventRequirements = rawNotes.slice(reqStart).trim();
      communicationNotes = rawNotes.slice(0, rawNotes.indexOf(REQ_MARKER)).trim();
    }
  }

  return {
    projectStatus,
    quotedTotal,
    invoiceRef,
    eventRequirements,
    communicationNotes,
    displayTags,
  };
}

function serializeClientNotes(eventRequirements: string, communicationNotes: string): string {
  const req = eventRequirements.trim();
  const comm = communicationNotes.trim();
  if (!req) return comm;
  if (!comm) return `${REQ_MARKER}\n${req}`;
  return `${REQ_MARKER}\n${req}\n\n${NOTES_MARKER}\n${comm}`;
}

function buildClientTags(
  displayTags: string[],
  projectStatus: ClientProjectStatus,
  quotedTotal?: number,
  invoiceRef?: string
): string[] {
  const tags = displayTags
    .map((t) => t.trim())
    .filter((t) => t && !t.startsWith('status:') && !t.startsWith('quote:') && !t.startsWith('invoice:'));

  tags.push(`status:${projectStatus}`);
  if (typeof quotedTotal === 'number' && !Number.isNaN(quotedTotal) && quotedTotal > 0) {
    tags.push(`quote:${quotedTotal}`);
  }
  if (invoiceRef?.trim()) {
    tags.push(`invoice:${invoiceRef.trim()}`);
  }
  return tags;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ClientManager() {
  const auth = useOptionalAuth();
  const {
    clients,
    createClientProfile,
    updateClientProfile,
    deleteClientProfile,
    getVisibleProjectsForUser,
    updateProject,
    setSelectedProjectId,
    setActiveTab,
  } = useEchoFrame();
  const { toast } = useToast();

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ClientProjectStatus>('all');

  // Create / Edit Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientProfile | null>(null);
  const [formName, setFormName] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formStatus, setFormStatus] = useState<ClientProjectStatus>('enquiry');
  const [formRequirements, setFormRequirements] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formQuotedTotal, setFormQuotedTotal] = useState('');
  const [formInvoiceRef, setFormInvoiceRef] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formLinkedEventId, setFormLinkedEventId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ClientProfile | null>(null);

  const enrichedClients = useMemo(() => {
    return clients.map((client) => {
      const linkedProjects = visibleProjects.filter((p) => p.clientId === client.id);
      const parsed = parseClientDetails(client, linkedProjects);
      const linkedQuotesTotal = linkedProjects.reduce(
        (sum, p) => sum + computeBudgetSummary(p).quotedTotal,
        0
      );
      const effectiveQuote =
        parsed.quotedTotal !== undefined
          ? parsed.quotedTotal
          : linkedQuotesTotal > 0
          ? linkedQuotesTotal
          : undefined;
      return {
        client,
        linkedProjects,
        parsed,
        effectiveQuote,
      };
    });
  }, [clients, visibleProjects]);

  const filteredClients = useMemo(() => {
    return enrichedClients.filter(({ client, linkedProjects, parsed }) => {
      if (statusFilter !== 'all' && parsed.projectStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          client.name,
          client.company,
          client.email,
          client.phone,
          client.notes,
          ...(client.tags || []),
          ...linkedProjects.map((p) => p.title),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedClients, statusFilter, searchQuery]);

  const summary = useMemo(() => {
    const enquiriesCount = enrichedClients.filter(
      (c) => c.parsed.projectStatus === 'enquiry' || c.parsed.projectStatus === 'proposal'
    ).length;
    const confirmedActiveCount = enrichedClients.filter(
      (c) => c.parsed.projectStatus === 'confirmed' || c.parsed.projectStatus === 'in_progress'
    ).length;
    const completedCount = enrichedClients.filter(
      (c) => c.parsed.projectStatus === 'completed'
    ).length;
    const totalQuoted = enrichedClients.reduce(
      (sum, c) => sum + (c.effectiveQuote || 0),
      0
    );
    const totalLinkedEvents = enrichedClients.reduce(
      (sum, c) => sum + c.linkedProjects.length,
      0
    );
    return {
      total: enrichedClients.length,
      enquiriesCount,
      confirmedActiveCount,
      completedCount,
      totalQuoted,
      totalLinkedEvents,
    };
  }, [enrichedClients]);

  const openCreateDialog = () => {
    setEditingClient(null);
    setFormName('');
    setFormCompany('');
    setFormEmail('');
    setFormPhone('');
    setFormStatus('enquiry');
    setFormRequirements('');
    setFormNotes('');
    setFormQuotedTotal('');
    setFormInvoiceRef('');
    setFormTags('');
    setFormLinkedEventId('');
    setDialogOpen(true);
  };

  const openEditDialog = (client: ClientProfile) => {
    const linked = visibleProjects.filter((p) => p.clientId === client.id);
    const parsed = parseClientDetails(client, linked);
    setEditingClient(client);
    setFormName(client.name);
    setFormCompany(client.company || '');
    setFormEmail(client.email || '');
    setFormPhone(client.phone || '');
    setFormStatus(parsed.projectStatus);
    setFormRequirements(parsed.eventRequirements);
    setFormNotes(parsed.communicationNotes);
    setFormQuotedTotal(parsed.quotedTotal !== undefined ? String(parsed.quotedTotal) : '');
    setFormInvoiceRef(parsed.invoiceRef || '');
    setFormTags(parsed.displayTags.join(', '));
    setFormLinkedEventId('');
    setDialogOpen(true);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const parsedQuote = formQuotedTotal.trim() ? Number(formQuotedTotal) : undefined;
    const displayTags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const serializedNotes = serializeClientNotes(formRequirements, formNotes);
    const tags = buildClientTags(displayTags, formStatus, parsedQuote, formInvoiceRef);

    let savedClient: ClientProfile;
    if (editingClient) {
      const linkedCount = visibleProjects.filter((p) => p.clientId === editingClient.id).length;
      savedClient = {
        ...editingClient,
        name: formName.trim(),
        company: formCompany.trim() || undefined,
        email: formEmail.trim() || undefined,
        phone: formPhone.trim() || undefined,
        notes: serializedNotes || undefined,
        tags,
        eventCount: Math.max(linkedCount, editingClient.eventCount || 0) + (formLinkedEventId ? 1 : 0),
      };
      updateClientProfile(savedClient);
      toast({
        title: 'Client profile updated',
        description: `${savedClient.name} saved.`,
        variant: 'success',
      });
    } else {
      savedClient = createClientProfile({
        name: formName.trim(),
        company: formCompany.trim() || undefined,
        email: formEmail.trim() || undefined,
        phone: formPhone.trim() || undefined,
        notes: serializedNotes || undefined,
        tags,
        eventCount: formLinkedEventId ? 1 : 0,
      });
      toast({
        title: 'Client added',
        description: `${savedClient.name} added to your agency roster.`,
        variant: 'success',
      });
    }

    if (formLinkedEventId) {
      const proj = visibleProjects.find((p) => p.id === formLinkedEventId);
      if (proj && proj.clientId !== savedClient.id) {
        updateProject({ ...proj, clientId: savedClient.id });
      }
    }

    setDialogOpen(false);
  };

  const handleLinkEvent = (clientId: string, projectId: string) => {
    if (!projectId) return;
    const proj = visibleProjects.find((p) => p.id === projectId);
    if (!proj) return;
    updateProject({ ...proj, clientId });
    toast({
      title: 'Event linked to client',
      description: `${proj.title} linked.`,
      variant: 'success',
    });
  };

  const handleUnlinkEvent = (proj: Project) => {
    updateProject({ ...proj, clientId: undefined });
    toast({
      title: 'Event unlinked',
      description: `${proj.title} removed from client.`,
      variant: 'info',
    });
  };

  const handleCopyProgressLink = async (projectId: string, projectTitle: string) => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/event/${encodeURIComponent(projectId)}`
        : `/event/${encodeURIComponent(projectId)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({
        title: 'Progress link copied',
        description: `Shareable portal link for ${projectTitle} copied to clipboard.`,
        variant: 'success',
      });
    } catch {
      toast({
        title: 'Portal link ready',
        description: url,
        variant: 'info',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-heading flex items-center gap-2">
            <Users className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>Client Management</span>
          </h1>
          <p className="text-body mt-1">
            Manage client enquiries, proposals, event requirements, invoices, linked events, and shareable client progress links.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={openCreateDialog}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
        >
          Add Client
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Total Clients"
          value={summary.total}
          subtitle={`${summary.totalLinkedEvents} linked events`}
          status="info"
          icon={<Users className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Enquiries & Proposals"
          value={summary.enquiriesCount}
          subtitle="Awaiting confirmation"
          status={summary.enquiriesCount > 0 ? 'warning' : 'neutral'}
          icon={<MessageSquare className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Confirmed & Active"
          value={summary.confirmedActiveCount}
          subtitle="In delivery pipeline"
          status="success"
          icon={<UserCheck className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Completed"
          value={summary.completedCount}
          subtitle="Delivered engagements"
          status="neutral"
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Quoted Pipeline"
          value={summary.totalQuoted > 0 ? formatInr(summary.totalQuoted) : '—'}
          subtitle="Recorded client quotes"
          status="info"
          icon={<IndianRupee className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Filter Bar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search client name, company, email, phone, invoice ref, or event..."
        ariaLabel="Search clients"
        resultCount={filteredClients.length}
        filters={
          <Select
            aria-label="Filter clients by project status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ClientProjectStatus)}
            containerClassName="w-44"
          >
            <option value="all">All Statuses</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        }
      />

      {/* Client Cards */}
      {filteredClients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No clients match current filters"
          description="Add a client profile to track enquiries, event requirements, invoices, and progress links."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              Add First Client
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredClients.map(({ client, linkedProjects, parsed, effectiveQuote }) => {
            const statusMeta = STATUS_META[parsed.projectStatus];
            const unlinkedEvents = visibleProjects.filter((p) => p.clientId !== client.id);

            return (
              <Card key={client.id} padding="md" className="space-y-4">
                <CardHeader
                  title={
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>{client.name}</span>
                      <Badge variant={statusMeta.variant} size="sm" dot>
                        {statusMeta.label}
                      </Badge>
                    </div>
                  }
                  subtitle={
                    client.company ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {client.company}
                      </span>
                    ) : (
                      'Independent Client'
                    )
                  }
                  action={
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(client)}
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(client)}
                        aria-label={`Delete ${client.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--status-danger)' }} />
                      </Button>
                    </div>
                  }
                />

                <CardContent className="space-y-3.5">
                  {/* Contact & Commercial Details */}
                  <div
                    className="rounded-[10px] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mail className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {client.email || 'No email recorded'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 font-mono">
                      <Phone className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                      <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                        {client.phone || 'No phone recorded'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <IndianRupee className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Quoted:{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {effectiveQuote !== undefined ? formatInr(effectiveQuote) : 'Not quoted yet'}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileText className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                      <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                        Invoice Ref:{' '}
                        <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                          {parsed.invoiceRef || '—'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Event Requirements & Communication Notes */}
                  {parsed.eventRequirements && (
                    <div className="space-y-1">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        Event Requirements
                      </div>
                      <p className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-primary)' }}>
                        {parsed.eventRequirements}
                      </p>
                    </div>
                  )}

                  {parsed.communicationNotes && (
                    <div className="space-y-1">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        Communication Notes
                      </div>
                      <p className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                        {parsed.communicationNotes}
                      </p>
                    </div>
                  )}

                  {parsed.displayTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {parsed.displayTags.map((tag) => (
                        <Badge key={tag} variant="neutral" size="sm">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {/* Linked Events & Shareable Progress Link */}
                  <div
                    className="space-y-2 pt-2.5"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Linked Events ({linkedProjects.length})</span>
                      </span>

                      {unlinkedEvents.length > 0 && (
                        <Select
                          aria-label={`Link event to ${client.name}`}
                          value=""
                          onChange={(e) => handleLinkEvent(client.id, e.target.value)}
                          containerClassName="w-52"
                          className="h-7 text-xs"
                        >
                          <option value="">+ Link Existing Event...</option>
                          {unlinkedEvents.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>

                    {linkedProjects.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        No events linked yet. Link an event above to activate a shareable client progress link (`/event/[id]`).
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {linkedProjects.map((proj) => {
                          const lifecycle = deriveEventLifecycleStatus(proj);
                          return (
                            <div
                              key={proj.id}
                              className="rounded-[8px] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              style={{
                                background: 'var(--bg-surface-0)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedProjectId(proj.id);
                                      setActiveTab('overview');
                                    }}
                                    className="text-xs font-semibold hover:underline text-left truncate cursor-pointer"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {proj.title}
                                  </button>
                                  <Badge variant="info" size="sm">
                                    {lifecycle}
                                  </Badge>
                                </div>
                                <div className="text-[11px] flex items-center gap-2 mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                                  <span className="inline-flex items-center gap-1">
                                    <CalendarRange className="h-3 w-3" />
                                    {proj.date}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono">/event/{proj.id}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void handleCopyProgressLink(proj.id, proj.title)}
                                  leftIcon={<Share2 className="h-3 w-3" />}
                                >
                                  Copy Link
                                </Button>
                                <a
                                  href={`/event/${encodeURIComponent(proj.id)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-[8px] px-2.5 h-7 text-xs font-medium transition-default hover:bg-[var(--bg-surface-2)]"
                                  style={{
                                    background: 'var(--bg-surface-1)',
                                    border: '1px solid var(--border-default)',
                                    color: 'var(--text-primary)',
                                  }}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>View</span>
                                </a>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleUnlinkEvent(proj)}
                                  title="Unlink event from client"
                                >
                                  Unlink
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Client Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingClient ? `Edit Client: ${editingClient.name}` : 'Add New Client'}
        description="Record client contact details, event requirements, communication notes, commercial quote, and invoice reference."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-form" variant="primary" size="sm">
              {editingClient ? 'Save Client' : 'Create Client'}
            </Button>
          </>
        }
      >
        <form
          id="client-form"
          onSubmit={handleSaveClient}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <Input
            label="Client Name"
            required
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Meera Krishnan"
          />

          <Input
            label="Company / Family / Organization"
            value={formCompany}
            onChange={(e) => setFormCompany(e.target.value)}
            placeholder="e.g. Meridian FinTech Pvt Ltd"
          />

          <Input
            label="Email"
            type="email"
            value={formEmail}
            onChange={(e) => setFormEmail(e.target.value)}
            placeholder="meera@company.in"
          />

          <Input
            label="Phone"
            value={formPhone}
            onChange={(e) => setFormPhone(e.target.value)}
            placeholder="+91 98200 12345"
          />

          <Select
            label="Project Status"
            value={formStatus}
            onChange={(e) => setFormStatus(e.target.value as ClientProjectStatus)}
          >
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>

          <Input
            label="Quoted Total (INR)"
            type="number"
            min="0"
            value={formQuotedTotal}
            onChange={(e) => setFormQuotedTotal(e.target.value)}
            placeholder="e.g. 450000"
          />

          <Input
            label="Invoice Reference"
            value={formInvoiceRef}
            onChange={(e) => setFormInvoiceRef(e.target.value)}
            placeholder="e.g. INV-2026-041"
            className="font-mono"
          />

          <Input
            label="Tags (comma-separated)"
            value={formTags}
            onChange={(e) => setFormTags(e.target.value)}
            placeholder="Enterprise, Wedding, VIP"
          />

          <div className="sm:col-span-2">
            <Select
              label="Link an Event (Optional)"
              value={formLinkedEventId}
              onChange={(e) => setFormLinkedEventId(e.target.value)}
            >
              <option value="">— Do not change linked events —</option>
              {visibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.date})
                </option>
              ))}
            </Select>
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Event Requirements"
              rows={2}
              value={formRequirements}
              onChange={(e) => setFormRequirements(e.target.value)}
              placeholder="Stage setup, bilingual Hindi/English AI host, 400 pax banquet seating..."
            />
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Communication Notes"
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Call summary, follow-up dates, preferred contact channel..."
            />
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteClientProfile(deleteTarget.id);
            toast({
              title: 'Client deleted',
              description: `${deleteTarget.name} removed.`,
              variant: 'info',
            });
            setDeleteTarget(null);
          }
        }}
        title="Delete Client Profile?"
        description={`Remove ${deleteTarget?.name || 'this client'} from your client roster? Linked events will remain intact.`}
        confirmLabel="Delete Client"
        variant="danger"
      />
    </div>
  );
}
