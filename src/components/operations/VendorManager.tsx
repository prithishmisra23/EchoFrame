'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Vendor } from '@/lib/types';
import { getProjectIncidents } from '@/lib/selectors';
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
  Truck,
  Plus,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Phone,
  Mail,
  User,
  Link2,
  Edit3,
  LayoutList,
  LayoutGrid,
} from 'lucide-react';

const DELIVERY_STATUS_META: Record<
  Vendor['deliveryStatus'],
  { label: string; tone: BadgeVariant }
> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  in_transit: { label: 'In Transit', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  delayed: { label: 'Delayed', tone: 'warning' },
  issue: { label: 'Operational Issue', tone: 'danger' },
};

export function VendorManager() {
  const { projects, selectedProjectId, incidents, addVendor, updateVendor } = useEchoFrame();
  const { toast } = useToast();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const scopedProjects = useMemo(
    () => (selectedProjectId ? projects.filter((p) => p.id === selectedProjectId) : projects),
    [projects, selectedProjectId]
  );

  const vendors = useMemo(
    () =>
      scopedProjects.flatMap((proj) =>
        (proj.vendors || []).map((v) => ({
          ...v,
          _projectId: proj.id,
          _projectTitle: proj.title,
        }))
      ),
    [scopedProjects]
  );

  const projectIncidents = useMemo(
    () => getProjectIncidents(incidents, selectedProjectId),
    [incidents, selectedProjectId]
  );

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterDelivery, setFilterDelivery] = useState<'all' | Vendor['deliveryStatus']>('all');

  // Add / Edit Vendor Dialog
  const [vendorDialogOpen, setVendorDialogOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<(Vendor & { _projectId: string }) | null>(null);
  const [formProjectId, setFormProjectId] = useState(activeProject?.id || projects[0]?.id || '');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('AV/Projector');
  const [formContactName, setFormContactName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formStatus, setFormStatus] = useState<Vendor['deliveryStatus']>('scheduled');
  const [formReq, setFormReq] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const [reqInputs, setReqInputs] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const categories = useMemo(() => {
    const set = new Set<string>([
      'AV/Projector',
      'Catering',
      'Fiber Wi-Fi',
      'Signage',
      'Power & Backup',
    ]);
    vendors.forEach((v) => v.serviceCategory && set.add(v.serviceCategory));
    return Array.from(set);
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    return vendors.filter((v) => {
      if (filterCategory !== 'all' && v.serviceCategory !== filterCategory) return false;
      if (filterDelivery !== 'all' && v.deliveryStatus !== filterDelivery) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${v.name} ${v.serviceCategory} ${v.contactName} ${v.assignedLocation} ${v.operationalNotes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vendors, filterCategory, filterDelivery, searchQuery]);

  const openAddDialog = () => {
    setEditingVendor(null);
    setFormProjectId(activeProject?.id || projects[0]?.id || '');
    setFormName('');
    setFormCategory('AV/Projector');
    setFormContactName('');
    setFormPhone('');
    setFormEmail('');
    setFormLocation('');
    setFormStatus('scheduled');
    setFormReq('');
    setFormNotes('');
    setVendorDialogOpen(true);
  };

  const openEditDialog = (vendor: Vendor & { _projectId: string }) => {
    setEditingVendor(vendor);
    setFormProjectId(vendor._projectId);
    setFormName(vendor.name);
    setFormCategory(vendor.serviceCategory);
    setFormContactName(vendor.contactName);
    setFormPhone(vendor.phone);
    setFormEmail(vendor.email);
    setFormLocation(vendor.assignedLocation);
    setFormStatus(vendor.deliveryStatus);
    setFormReq(vendor.outstandingRequirements.join('\n'));
    setFormNotes(vendor.operationalNotes);
    setVendorDialogOpen(true);
  };

  const handleSaveVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formProjectId) return;

    const parsedReqs = formReq
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingVendor) {
      updateVendor(editingVendor._projectId, {
        id: editingVendor.id,
        name: formName.trim(),
        serviceCategory: formCategory,
        contactName: formContactName.trim() || 'Operations Desk',
        phone: formPhone.trim() || '+91 98000 00000',
        email: formEmail.trim() || 'ops@vendor.in',
        assignedLocation: formLocation.trim() || 'Main Venue',
        deliveryStatus: formStatus,
        outstandingRequirements: parsedReqs,
        linkedIncidentIds: editingVendor.linkedIncidentIds,
        operationalNotes: formNotes.trim(),
      });
      toast({
        title: 'Vendor updated',
        description: `${formName.trim()} changes saved.`,
        variant: 'success',
      });
    } else {
      addVendor(formProjectId, {
        name: formName.trim(),
        serviceCategory: formCategory,
        contactName: formContactName.trim() || 'Operations Desk',
        phone: formPhone.trim() || '+91 98000 00000',
        email: formEmail.trim() || 'ops@vendor.in',
        assignedLocation: formLocation.trim() || 'Main Venue',
        deliveryStatus: formStatus,
        outstandingRequirements: parsedReqs,
        linkedIncidentIds: [],
        operationalNotes: formNotes.trim(),
      });
      toast({
        title: 'Vendor added',
        description: `${formName.trim()} registered for operations.`,
        variant: 'success',
      });
    }

    setVendorDialogOpen(false);
  };

  const handleAddRequirement = (vendor: Vendor & { _projectId: string }) => {
    const text = (reqInputs[vendor.id] || '').trim();
    if (!text) return;
    updateVendor(vendor._projectId, {
      ...vendor,
      outstandingRequirements: [...vendor.outstandingRequirements, text],
    });
    setReqInputs((prev) => ({ ...prev, [vendor.id]: '' }));
    toast({ title: 'Requirement added', description: text, variant: 'info' });
  };

  const handleRemoveRequirement = (vendor: Vendor & { _projectId: string }, idx: number) => {
    updateVendor(vendor._projectId, {
      ...vendor,
      outstandingRequirements: vendor.outstandingRequirements.filter((_, i) => i !== idx),
    });
    toast({ title: 'Requirement fulfilled', variant: 'success' });
  };

  const handleToggleIncidentLink = (
    vendor: Vendor & { _projectId: string },
    incidentId: string
  ) => {
    if (!incidentId) return;
    const exists = vendor.linkedIncidentIds.includes(incidentId);
    updateVendor(vendor._projectId, {
      ...vendor,
      linkedIncidentIds: exists
        ? vendor.linkedIncidentIds.filter((id) => id !== incidentId)
        : [...vendor.linkedIncidentIds, incidentId],
    });
    toast({
      title: exists ? 'Incident unlinked' : 'Incident linked',
      description: `${incidentId} ${exists ? 'removed from' : 'linked to'} ${vendor.name}.`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header & View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Vendor Operations ({filteredVendors.length})
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Track delivery readiness, outstanding requirements, linked incidents, and on-site contacts.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Tabs
            variant="segmented"
            size="sm"
            ariaLabel="Vendor view mode"
            value={viewMode}
            onChange={(id) => setViewMode(id as 'table' | 'cards')}
            items={[
              { id: 'table', label: 'Table', icon: <LayoutList className="h-3.5 w-3.5" /> },
              { id: 'cards', label: 'Detailed Cards', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
            ]}
          />
          <Button
            variant="primary"
            size="sm"
            onClick={openAddDialog}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Add Vendor
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search vendor, contact, location, notes..."
        ariaLabel="Search vendors"
        resultCount={filteredVendors.length}
        filters={
          <>
            <Select
              aria-label="Filter vendors by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              containerClassName="w-40"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter vendors by delivery status"
              value={filterDelivery}
              onChange={(e) =>
                setFilterDelivery(e.target.value as 'all' | Vendor['deliveryStatus'])
              }
              containerClassName="w-44"
            >
              <option value="all">All Delivery Statuses</option>
              {Object.entries(DELIVERY_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {filteredVendors.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title="No vendors match current filters"
          description="Clear filters or register a new event vendor."
          action={
            <Button variant="primary" size="sm" onClick={openAddDialog}>
              Add Vendor
            </Button>
          }
        />
      ) : viewMode === 'table' ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vendor &amp; Category</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Assigned Location</TableHead>
              <TableHead>Delivery Status</TableHead>
              <TableHead>Requirements &amp; Incidents</TableHead>
              <TableHead>Operational Notes</TableHead>
              <TableHead align="right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredVendors.map((vendor) => {
              const statusMeta = DELIVERY_STATUS_META[vendor.deliveryStatus];
              const linkedIncidents = projectIncidents.filter((inc) =>
                vendor.linkedIncidentIds.includes(inc.id)
              );

              return (
                <TableRow key={`${vendor._projectId}-${vendor.id}`}>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {vendor.name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="neutral" size="sm">
                          {vendor.serviceCategory}
                        </Badge>
                        {!selectedProjectId && (
                          <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                            {vendor._projectTitle}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {vendor.contactName}
                      </div>
                      <div className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {vendor.phone}
                      </div>
                      <div style={{ color: 'var(--text-tertiary)' }}>{vendor.email}</div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-primary)' }}>
                      <MapPin className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>{vendor.assignedLocation}</span>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-col gap-1.5 min-w-[140px]">
                      <StatusIndicator status={statusMeta.tone} label={statusMeta.label} />
                      <Select
                        aria-label={`Change delivery status for ${vendor.name}`}
                        value={vendor.deliveryStatus}
                        onChange={(e) => {
                          const next = e.target.value as Vendor['deliveryStatus'];
                          updateVendor(vendor._projectId, { ...vendor, deliveryStatus: next });
                          toast({
                            title: 'Delivery status updated',
                            description: `${vendor.name} → ${DELIVERY_STATUS_META[next].label}`,
                          });
                        }}
                        className="h-7 text-[11px]"
                      >
                        {Object.entries(DELIVERY_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-1">
                      <Badge
                        variant={vendor.outstandingRequirements.length > 0 ? 'warning' : 'success'}
                        size="sm"
                      >
                        {vendor.outstandingRequirements.length === 0
                          ? 'All fulfilled'
                          : `${vendor.outstandingRequirements.length} open`}
                      </Badge>
                      {linkedIncidents.length > 0 && (
                        <div>
                          <Badge variant="danger" size="sm">
                            {linkedIncidents.length} linked incident
                            {linkedIncidents.length > 1 ? 's' : ''}
                          </Badge>
                        </div>
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="max-w-[220px]">
                    <p className="text-xs line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                      {vendor.operationalNotes || '—'}
                    </p>
                  </TableCell>

                  <TableCell align="right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditDialog(vendor)}
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        /* Detailed Cards View */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredVendors.map((vendor) => {
            const statusMeta = DELIVERY_STATUS_META[vendor.deliveryStatus];
            const linkedIncidents = projectIncidents.filter((inc) =>
              vendor.linkedIncidentIds.includes(inc.id)
            );
            const currentNoteDraft =
              noteDrafts[vendor.id] !== undefined ? noteDrafts[vendor.id] : vendor.operationalNotes;

            return (
              <Card
                key={`${vendor._projectId}-${vendor.id}`}
                className="space-y-4"
                style={{
                  borderColor:
                    vendor.deliveryStatus === 'issue'
                      ? 'var(--status-danger-border)'
                      : vendor.deliveryStatus === 'delayed'
                      ? 'var(--status-warning-border)'
                      : undefined,
                }}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Truck className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {vendor.name}
                      </h3>
                      <Badge variant="neutral" size="sm">
                        {vendor.serviceCategory}
                      </Badge>
                    </div>
                    <div
                      className="text-xs flex items-center gap-1.5 mt-1"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <MapPin className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>{vendor.assignedLocation}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <StatusIndicator status={statusMeta.tone} label={statusMeta.label} />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditDialog(vendor)}
                      aria-label={`Edit ${vendor.name}`}
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  </div>
                </div>

                {/* Contact Row */}
                <div
                  className="rounded-[10px] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <User className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                    <span className="truncate">{vendor.contactName}</span>
                  </div>
                  <div
                    className="flex items-center gap-1.5 font-mono"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Phone className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                    <span className="truncate">{vendor.phone}</span>
                  </div>
                  <div className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <Mail className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                    <span className="truncate">{vendor.email}</span>
                  </div>
                </div>

                {/* Outstanding Requirements */}
                <div className="space-y-2">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>Outstanding Requirements ({vendor.outstandingRequirements.length})</span>
                  </div>

                  {vendor.outstandingRequirements.length === 0 ? (
                    <p
                      className="text-xs flex items-center gap-1.5"
                      style={{ color: 'var(--status-success)' }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>All deliverables fulfilled.</span>
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {vendor.outstandingRequirements.map((req, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-[8px]"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span>{req}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveRequirement(vendor, idx)}
                          >
                            Done
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex gap-2">
                    <Input
                      value={reqInputs[vendor.id] || ''}
                      onChange={(e) =>
                        setReqInputs((prev) => ({ ...prev, [vendor.id]: e.target.value }))
                      }
                      placeholder="Add outstanding requirement..."
                      containerClassName="flex-1"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!(reqInputs[vendor.id] || '').trim()}
                      onClick={() => handleAddRequirement(vendor)}
                    >
                      Add
                    </Button>
                  </div>
                </div>

                {/* Linked Incidents */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Linked Incidents ({linkedIncidents.length})</span>
                    </span>
                    <Select
                      aria-label={`Link incident to ${vendor.name}`}
                      value=""
                      onChange={(e) => handleToggleIncidentLink(vendor, e.target.value)}
                      containerClassName="w-52"
                      className="h-8 text-xs"
                    >
                      <option value="">Link / Unlink Incident...</option>
                      {projectIncidents.map((inc) => (
                        <option key={inc.id} value={inc.id}>
                          {vendor.linkedIncidentIds.includes(inc.id) ? 'Unlink: ' : 'Link: '}
                          {inc.id} — {inc.title.slice(0, 30)}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {linkedIncidents.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedIncidents.map((inc) => (
                        <Badge key={inc.id} variant="warning" size="sm">
                          <AlertTriangle className="h-3 w-3" />
                          <span className="font-mono">{inc.id}</span>: {inc.title.slice(0, 36)}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                      No linked incidents.
                    </p>
                  )}
                </div>

                {/* Operational Notes */}
                <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      Operational Notes
                    </span>
                    {noteDrafts[vendor.id] !== undefined &&
                      noteDrafts[vendor.id] !== vendor.operationalNotes && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            updateVendor(vendor._projectId, {
                              ...vendor,
                              operationalNotes: currentNoteDraft,
                            });
                            toast({ title: 'Notes saved', variant: 'success' });
                          }}
                        >
                          Save Notes
                        </Button>
                      )}
                  </div>
                  <Textarea
                    rows={2}
                    value={currentNoteDraft}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [vendor.id]: e.target.value }))
                    }
                    placeholder="Internal logistics & readiness notes..."
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Vendor Dialog */}
      <Dialog
        open={vendorDialogOpen}
        onClose={() => setVendorDialogOpen(false)}
        title={editingVendor ? `Edit Vendor: ${editingVendor.name}` : 'Register Operational Vendor'}
        description="Manage vendor contact details, assigned location, delivery status, and requirements."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setVendorDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="vendor-form" variant="primary" size="sm">
              {editingVendor ? 'Save Changes' : 'Save Vendor'}
            </Button>
          </>
        }
      >
        <form
          id="vendor-form"
          onSubmit={handleSaveVendor}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <Input
            label="Vendor Name"
            required
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Apex AV Productions"
          />

          <Select
            label="Service Category"
            value={formCategory}
            onChange={(e) => setFormCategory(e.target.value)}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          {!editingVendor && (
            <Select
              label="Event"
              value={formProjectId}
              onChange={(e) => setFormProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          )}

          <Select
            label="Delivery Status"
            value={formStatus}
            onChange={(e) => setFormStatus(e.target.value as Vendor['deliveryStatus'])}
          >
            {Object.entries(DELIVERY_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>

          <Input
            label="On-site Contact Name"
            value={formContactName}
            onChange={(e) => setFormContactName(e.target.value)}
            placeholder="e.g. Vikram Malhotra"
          />

          <Input
            label="Contact Phone"
            value={formPhone}
            onChange={(e) => setFormPhone(e.target.value)}
            placeholder="+91 98000 00000"
          />

          <Input
            label="Contact Email"
            type="email"
            value={formEmail}
            onChange={(e) => setFormEmail(e.target.value)}
            placeholder="ops@vendor.in"
          />

          <Input
            label="Assigned Hall / Location"
            value={formLocation}
            onChange={(e) => setFormLocation(e.target.value)}
            placeholder="e.g. Hall B — AV Booth"
          />

          <div className="sm:col-span-2">
            <Textarea
              label="Outstanding Requirements (one per line)"
              rows={2}
              value={formReq}
              onChange={(e) => setFormReq(e.target.value)}
              placeholder="Backup HDMI 2.1 matrix&#10;Spare wireless handheld mic"
            />
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Operational Notes"
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Logistics, gate pass, or setup window notes..."
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
