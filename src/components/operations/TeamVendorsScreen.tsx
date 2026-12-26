'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import {
  deriveEventLifecycleStatus,
  getProjectIncidents,
  getProjectTasks,
  getVendorBreakdown,
  getVolunteerAvailability,
} from '@/lib/selectors';
import type { Vendor, Volunteer } from '@/lib/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  EmptyState,
  Input,
  KpiCard,
  SearchFilterBar,
  Select,
  StatusIndicator,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Link2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Truck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';

const AVAILABILITY_META: Record<
  Volunteer['availability'],
  { label: string; status: 'success' | 'warning' | 'neutral' }
> = {
  available: { label: 'Available', status: 'success' },
  busy: { label: 'Busy', status: 'warning' },
  off_duty: { label: 'Off Duty', status: 'neutral' },
};

const DELIVERY_STATUS_META: Record<
  Vendor['deliveryStatus'],
  { label: string; variant: 'neutral' | 'warning' | 'success' | 'danger' | 'info' }
> = {
  scheduled: { label: 'Scheduled', variant: 'neutral' },
  in_transit: { label: 'In Transit', variant: 'info' },
  delivered: { label: 'Delivered', variant: 'success' },
  delayed: { label: 'Delayed', variant: 'warning' },
  issue: { label: 'Operational Issue', variant: 'danger' },
};

const NEXT_AVAILABILITY: Record<Volunteer['availability'], Volunteer['availability']> = {
  available: 'busy',
  busy: 'off_duty',
  off_duty: 'available',
};

export function TeamVendorsScreen() {
  const {
    projects,
    tasks,
    incidents,
    selectedProjectId,
    setSelectedProjectId,
    addVolunteer,
    updateVolunteer,
    addVendor,
    updateVendor,
  } = useEchoFrame();
  const { toast } = useToast();

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || eventProjects[0] || projects[0];

  const volunteerStats = useMemo(
    () => getVolunteerAvailability(activeProject),
    [activeProject]
  );
  const vendorStats = useMemo(
    () => getVendorBreakdown(activeProject),
    [activeProject]
  );
  const projectTasks = useMemo(
    () => getProjectTasks(tasks, activeProject?.id),
    [tasks, activeProject?.id]
  );
  const projectIncidents = useMemo(
    () => getProjectIncidents(incidents, activeProject?.id),
    [incidents, activeProject?.id]
  );

  const volunteers = volunteerStats.items;
  const vendors = vendorStats.items;
  const halls = useMemo(() => activeProject?.halls || [], [activeProject?.halls]);

  const [activeSubTab, setActiveSubTab] = useState<'volunteers' | 'vendors'>('volunteers');

  // --- Volunteer Filters & Dialogs ---
  const [volSearch, setVolSearch] = useState('');
  const [volTeamFilter, setVolTeamFilter] = useState('all');
  const [volAvailFilter, setVolAvailFilter] = useState<'all' | Volunteer['availability']>('all');

  const [volDialogOpen, setVolDialogOpen] = useState(false);
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [volName, setVolName] = useState('');
  const [volRole, setVolRole] = useState('');
  const [volTeam, setVolTeam] = useState('AV Tech');
  const [volHall, setVolHall] = useState('');
  const [volPhone, setVolPhone] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volAvailability, setVolAvailability] = useState<Volunteer['availability']>('available');

  // --- Vendor Filters & Dialogs ---
  const [venSearch, setVenSearch] = useState('');
  const [venCatFilter, setVenCatFilter] = useState('all');
  const [venStatusFilter, setVenStatusFilter] = useState<'all' | Vendor['deliveryStatus']>('all');
  const [reqInputs, setReqInputs] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [venDialogOpen, setVenDialogOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [venName, setVenName] = useState('');
  const [venCategory, setVenCategory] = useState('AV/Projector');
  const [venContactName, setVenContactName] = useState('');
  const [venPhone, setVenPhone] = useState('');
  const [venEmail, setVenEmail] = useState('');
  const [venLocation, setVenLocation] = useState('');
  const [venStatus, setVenStatus] = useState<Vendor['deliveryStatus']>('scheduled');
  const [venReqText, setVenReqText] = useState('');
  const [venNotes, setVenNotes] = useState('');

  const uniqueTeams = useMemo(() => {
    const set = new Set<string>(['AV Tech', 'Stage Ops', 'Registration', 'Hospitality']);
    volunteers.forEach((v) => v.team && set.add(v.team));
    return Array.from(set);
  }, [volunteers]);

  const uniqueHalls = useMemo(() => {
    const set = new Set<string>();
    halls.forEach((h) => set.add(h.name));
    volunteers.forEach((v) => v.assignedHall && set.add(v.assignedHall));
    return Array.from(set);
  }, [halls, volunteers]);

  const vendorCategories = useMemo(() => {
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

  const filteredVolunteers = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    return volunteers.filter((v) => {
      if (volTeamFilter !== 'all' && v.team !== volTeamFilter) return false;
      if (volAvailFilter !== 'all' && v.availability !== volAvailFilter) return false;
      if (q) {
        const hay = `${v.name} ${v.role} ${v.team} ${v.assignedHall} ${v.phone} ${v.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [volunteers, volTeamFilter, volAvailFilter, volSearch]);

  const filteredVendors = useMemo(() => {
    const q = venSearch.trim().toLowerCase();
    return vendors.filter((v) => {
      if (venCatFilter !== 'all' && v.serviceCategory !== venCatFilter) return false;
      if (venStatusFilter !== 'all' && v.deliveryStatus !== venStatusFilter) return false;
      if (q) {
        const hay = `${v.name} ${v.serviceCategory} ${v.contactName} ${v.assignedLocation} ${v.operationalNotes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vendors, venCatFilter, venStatusFilter, venSearch]);

  const getVolunteerTaskCounts = (vol: Volunteer) => {
    const assigned = projectTasks.filter(
      (t) =>
        t.assignedPersonId === vol.id ||
        (t.assignedPersonName &&
          t.assignedPersonName.toLowerCase() === vol.name.toLowerCase())
    );
    const active = assigned.filter((t) => t.status !== 'completed' && t.status !== 'failed');
    return { total: assigned.length, active: active.length };
  };

  // Volunteer Dialog Openers & Save
  const openAddVolunteer = () => {
    setEditingVolunteer(null);
    setVolName('');
    setVolRole('');
    setVolTeam(uniqueTeams[0] || 'AV Tech');
    setVolHall(uniqueHalls[0] || 'Main Stage');
    setVolPhone('');
    setVolEmail('');
    setVolAvailability('available');
    setVolDialogOpen(true);
  };

  const openEditVolunteer = (vol: Volunteer) => {
    setEditingVolunteer(vol);
    setVolName(vol.name);
    setVolRole(vol.role);
    setVolTeam(vol.team);
    setVolHall(vol.assignedHall);
    setVolPhone(vol.phone);
    setVolEmail(vol.email);
    setVolAvailability(vol.availability);
    setVolDialogOpen(true);
  };

  const handleSaveVolunteer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!volName.trim() || !activeProject) return;

    if (editingVolunteer) {
      updateVolunteer(activeProject.id, {
        ...editingVolunteer,
        name: volName.trim(),
        role: volRole.trim() || 'Operations Volunteer',
        team: volTeam,
        assignedHall: volHall || 'All Zones',
        phone: volPhone.trim() || '+91 98000 00000',
        email: volEmail.trim() || 'volunteer@event.local',
        availability: volAvailability,
      });
      toast({
        title: 'Volunteer updated',
        description: `${volName.trim()} details saved.`,
        variant: 'success',
      });
    } else {
      addVolunteer(activeProject.id, {
        name: volName.trim(),
        role: volRole.trim() || 'Operations Volunteer',
        team: volTeam,
        assignedHall: volHall || 'All Zones',
        phone: volPhone.trim() || '+91 98000 00000',
        email: volEmail.trim() || 'volunteer@event.local',
        availability: volAvailability,
      });
      toast({
        title: 'Volunteer added',
        description: `${volName.trim()} assigned to ${volTeam}.`,
        variant: 'success',
      });
    }
    setVolDialogOpen(false);
  };

  const handleToggleVolunteerAvailability = (vol: Volunteer) => {
    if (!activeProject) return;
    const next = NEXT_AVAILABILITY[vol.availability];
    updateVolunteer(activeProject.id, { ...vol, availability: next });
    toast({
      title: `${vol.name} marked ${AVAILABILITY_META[next].label}`,
      variant: 'info',
      durationMs: 2500,
    });
  };

  // Vendor Dialog Openers & Save
  const openAddVendor = () => {
    setEditingVendor(null);
    setVenName('');
    setVenCategory(vendorCategories[0] || 'AV/Projector');
    setVenContactName('');
    setVenPhone('');
    setVenEmail('');
    setVenLocation(uniqueHalls[0] || 'Main Venue');
    setVenStatus('scheduled');
    setVenReqText('');
    setVenNotes('');
    setVenDialogOpen(true);
  };

  const openEditVendor = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setVenName(vendor.name);
    setVenCategory(vendor.serviceCategory);
    setVenContactName(vendor.contactName);
    setVenPhone(vendor.phone);
    setVenEmail(vendor.email);
    setVenLocation(vendor.assignedLocation);
    setVenStatus(vendor.deliveryStatus);
    setVenReqText(vendor.outstandingRequirements.join('\n'));
    setVenNotes(vendor.operationalNotes);
    setVenDialogOpen(true);
  };

  const handleSaveVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!venName.trim() || !activeProject) return;

    const reqs = venReqText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingVendor) {
      updateVendor(activeProject.id, {
        ...editingVendor,
        name: venName.trim(),
        serviceCategory: venCategory,
        contactName: venContactName.trim() || 'Operations Desk',
        phone: venPhone.trim() || '+91 98000 00000',
        email: venEmail.trim() || 'ops@vendor.in',
        assignedLocation: venLocation.trim() || 'Main Venue',
        deliveryStatus: venStatus,
        outstandingRequirements: reqs,
        operationalNotes: venNotes.trim(),
      });
      toast({
        title: 'Vendor updated',
        description: `${venName.trim()} record saved.`,
        variant: 'success',
      });
    } else {
      addVendor(activeProject.id, {
        name: venName.trim(),
        serviceCategory: venCategory,
        contactName: venContactName.trim() || 'Operations Desk',
        phone: venPhone.trim() || '+91 98000 00000',
        email: venEmail.trim() || 'ops@vendor.in',
        assignedLocation: venLocation.trim() || 'Main Venue',
        deliveryStatus: venStatus,
        outstandingRequirements: reqs,
        linkedIncidentIds: [],
        operationalNotes: venNotes.trim(),
      });
      toast({
        title: 'Vendor registered',
        description: `${venName.trim()} added to Vendor Operations.`,
        variant: 'success',
      });
    }
    setVenDialogOpen(false);
  };

  const handleAddRequirement = (vendor: Vendor) => {
    if (!activeProject) return;
    const text = (reqInputs[vendor.id] || '').trim();
    if (!text) return;
    updateVendor(activeProject.id, {
      ...vendor,
      outstandingRequirements: [...vendor.outstandingRequirements, text],
    });
    setReqInputs((prev) => ({ ...prev, [vendor.id]: '' }));
    toast({ title: 'Requirement added', variant: 'info', durationMs: 2000 });
  };

  const handleRemoveRequirement = (vendor: Vendor, idx: number) => {
    if (!activeProject) return;
    updateVendor(activeProject.id, {
      ...vendor,
      outstandingRequirements: vendor.outstandingRequirements.filter((_, i) => i !== idx),
    });
    toast({ title: 'Deliverable marked fulfilled', variant: 'success', durationMs: 2000 });
  };

  const handleToggleIncidentLink = (vendor: Vendor, incidentId: string) => {
    if (!activeProject || !incidentId) return;
    const exists = vendor.linkedIncidentIds.includes(incidentId);
    updateVendor(activeProject.id, {
      ...vendor,
      linkedIncidentIds: exists
        ? vendor.linkedIncidentIds.filter((id) => id !== incidentId)
        : [...vendor.linkedIncidentIds, incidentId],
    });
    toast({
      title: exists ? 'Incident unlinked' : 'Incident linked to vendor',
      variant: 'info',
      durationMs: 2000,
    });
  };

  const lifecycle = deriveEventLifecycleStatus(activeProject);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-heading flex items-center gap-2">
              <Users className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Team &amp; Vendors</span>
            </h1>
            <Badge variant={lifecycle === 'Live' ? 'success' : 'neutral'} size="sm" dot>
              {lifecycle}
            </Badge>
          </div>
          <p className="text-body mt-1 max-w-2xl">
            Manage on-site volunteer teams, hall coverage, task load, vendor deliveries, outstanding deliverables, and linked incidents.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-shrink-0">
          <Select
            aria-label="Select Event"
            value={activeProject?.id || ''}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: p.title }))}
            containerClassName="w-full sm:w-52"
            className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
          />

          {activeSubTab === 'volunteers' ? (
            <Button
              variant="primary"
              size="md"
              onClick={openAddVolunteer}
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
              className="whitespace-nowrap shrink-0"
            >
              Add Volunteer
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              onClick={openAddVendor}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="whitespace-nowrap shrink-0"
            >
              Add Vendor
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Total Volunteers"
          value={volunteerStats.total}
          subtitle={`${volunteerStats.busy} currently busy`}
          icon={<Users className="h-4 w-4" />}
          status="accent"
          onClick={() => setActiveSubTab('volunteers')}
        />
        <KpiCard
          label="Available Staff"
          value={volunteerStats.available}
          subtitle={`${volunteerStats.offDuty} off duty`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          status="success"
          onClick={() => setActiveSubTab('volunteers')}
        />
        <KpiCard
          label="Active Vendors"
          value={vendorStats.total}
          subtitle={`${vendorStats.delivered} delivered on-site`}
          icon={<Truck className="h-4 w-4" />}
          status="info"
          onClick={() => setActiveSubTab('vendors')}
        />
        <KpiCard
          label="Vendor Delays / Issues"
          value={vendorStats.delayed + vendorStats.issue}
          subtitle={`${vendorStats.inTransit} in transit`}
          icon={<AlertTriangle className="h-4 w-4" />}
          status={vendorStats.delayed + vendorStats.issue > 0 ? 'warning' : 'neutral'}
          onClick={() => setActiveSubTab('vendors')}
        />
      </div>

      {/* Main Directory Tabs */}
      <Tabs
        value={activeSubTab}
        onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
        ariaLabel="Team and Vendor directories"
        items={[
          {
            id: 'volunteers',
            label: 'Volunteer Teams',
            badge: volunteerStats.total,
            icon: <Users className="h-3.5 w-3.5" />,
          },
          {
            id: 'vendors',
            label: 'Vendor Operations',
            badge: vendorStats.total,
            icon: <Truck className="h-3.5 w-3.5" />,
          },
        ]}
      />

      {/* TAB 1: VOLUNTEER TEAMS */}
      <TabPanel id="volunteers" activeValue={activeSubTab} className="space-y-4">
        <SearchFilterBar
          searchValue={volSearch}
          onSearchChange={setVolSearch}
          placeholder="Search volunteer by name, role, hall, phone..."
          ariaLabel="Search volunteers"
          resultCount={filteredVolunteers.length}
          filters={
            <>
              <Select
                aria-label="Filter by Team"
                value={volTeamFilter}
                onChange={(e) => setVolTeamFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Teams' },
                  ...uniqueTeams.map((t) => ({ value: t, label: t })),
                ]}
              />
              <Select
                aria-label="Filter by Availability"
                value={volAvailFilter}
                onChange={(e) =>
                  setVolAvailFilter(e.target.value as 'all' | Volunteer['availability'])
                }
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'available', label: 'Available' },
                  { value: 'busy', label: 'Busy' },
                  { value: 'off_duty', label: 'Off Duty' },
                ]}
              />
            </>
          }
        />

        {filteredVolunteers.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No volunteers match these filters"
            description="Adjust your search or add a new volunteer to this event."
            action={
              <Button variant="primary" size="sm" onClick={openAddVolunteer}>
                Add Volunteer
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredVolunteers.map((vol) => {
              const availMeta = AVAILABILITY_META[vol.availability];
              const counts = getVolunteerTaskCounts(vol);

              return (
                <Card key={vol.id} padding="sm" className="flex flex-col justify-between gap-3">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3
                          className="text-sm font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {vol.name}
                        </h3>
                        <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {vol.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleVolunteerAvailability(vol)}
                        title="Click to cycle availability"
                        className="rounded-[6px] px-2 py-1 transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-default)',
                        }}
                      >
                        <StatusIndicator status={availMeta.status} label={availMeta.label} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral" size="sm">
                        {vol.team}
                      </Badge>
                      <Badge variant="accent" size="sm">
                        <MapPin className="h-3 w-3" />
                        <span>{vol.assignedHall}</span>
                      </Badge>
                      <Badge variant={counts.active > 0 ? 'warning' : 'neutral'} size="sm">
                        {counts.active} active / {counts.total} tasks
                      </Badge>
                    </div>

                    <div
                      className="rounded-[8px] p-2.5 space-y-1 text-xs"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        className="flex items-center gap-2 font-mono truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Phone className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                        <span className="truncate">{vol.phone}</span>
                      </div>
                      <div
                        className="flex items-center gap-2 truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Mail className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                        <span className="truncate">{vol.email}</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="pt-2.5 flex items-center justify-between gap-2"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleVolunteerAvailability(vol)}
                      className="flex-1"
                    >
                      Cycle Availability
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditVolunteer(vol)}
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </TabPanel>

      {/* TAB 2: VENDOR OPERATIONS */}
      <TabPanel id="vendors" activeValue={activeSubTab} className="space-y-4">
        <SearchFilterBar
          searchValue={venSearch}
          onSearchChange={setVenSearch}
          placeholder="Search vendor, contact, location, notes..."
          ariaLabel="Search vendors"
          resultCount={filteredVendors.length}
          filters={
            <>
              <Select
                aria-label="Filter by Vendor Category"
                value={venCatFilter}
                onChange={(e) => setVenCatFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...vendorCategories.map((c) => ({ value: c, label: c })),
                ]}
              />
              <Select
                aria-label="Filter by Delivery Status"
                value={venStatusFilter}
                onChange={(e) =>
                  setVenStatusFilter(e.target.value as 'all' | Vendor['deliveryStatus'])
                }
                options={[
                  { value: 'all', label: 'All Delivery Statuses' },
                  ...Object.entries(DELIVERY_STATUS_META).map(([value, meta]) => ({
                    value,
                    label: meta.label,
                  })),
                ]}
              />
            </>
          }
        />

        {filteredVendors.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-5 w-5" />}
            title="No vendors match these filters"
            description="Adjust your filters or register a new vendor for this event."
            action={
              <Button variant="primary" size="sm" onClick={openAddVendor}>
                Add Vendor
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredVendors.map((vendor) => {
              const statusMeta = DELIVERY_STATUS_META[vendor.deliveryStatus];
              const linkedIncs = projectIncidents.filter((inc) =>
                vendor.linkedIncidentIds.includes(inc.id)
              );
              const noteDraft =
                noteDrafts[vendor.id] !== undefined
                  ? noteDrafts[vendor.id]
                  : vendor.operationalNotes;

              return (
                <Card key={vendor.id} padding="md">
                  <CardHeader
                    icon={<Truck className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                    title={
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{vendor.name}</span>
                        <Badge variant="neutral" size="sm">
                          {vendor.serviceCategory}
                        </Badge>
                      </div>
                    }
                    subtitle={
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                        {vendor.assignedLocation}
                      </span>
                    }
                    action={
                      <div className="flex items-center gap-2">
                        <Badge variant={statusMeta.variant} size="sm" dot>
                          {statusMeta.label}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditVendor(vendor)}
                          aria-label={`Edit ${vendor.name}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    }
                  />

                  <CardContent>
                    {/* Quick Status & Contact */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div
                        className="rounded-[8px] px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs flex-1"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span
                          className="inline-flex items-center gap-1.5 font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <User className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
                          {vendor.contactName}
                        </span>
                        <span
                          className="inline-flex items-center gap-1.5 font-mono"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Phone className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
                          {vendor.phone}
                        </span>
                        <span
                          className="inline-flex items-center gap-1.5 truncate"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Mail className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
                          {vendor.email}
                        </span>
                      </div>

                      <Select
                        aria-label={`Delivery status for ${vendor.name}`}
                        value={vendor.deliveryStatus}
                        onChange={(e) =>
                          activeProject &&
                          updateVendor(activeProject.id, {
                            ...vendor,
                            deliveryStatus: e.target.value as Vendor['deliveryStatus'],
                          })
                        }
                        options={Object.entries(DELIVERY_STATUS_META).map(([value, meta]) => ({
                          value,
                          label: meta.label,
                        }))}
                        containerClassName="sm:w-40"
                      />
                    </div>

                    {/* Outstanding Requirements */}
                    <div className="space-y-2">
                      <div
                        className="text-xs font-semibold flex items-center gap-1.5"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <ClipboardList className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span>
                          Outstanding Requirements ({vendor.outstandingRequirements.length})
                        </span>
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
                              className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-[8px]"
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
                          size="md"
                          onClick={() => handleAddRequirement(vendor)}
                          disabled={!(reqInputs[vendor.id] || '').trim()}
                        >
                          Add
                        </Button>
                      </div>
                    </div>

                    {/* Linked Incidents */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          className="text-xs font-semibold flex items-center gap-1.5"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          <span>Linked Incidents ({linkedIncs.length})</span>
                        </span>

                        <Select
                          aria-label={`Link incident to ${vendor.name}`}
                          value=""
                          onChange={(e) => handleToggleIncidentLink(vendor, e.target.value)}
                          options={[
                            { value: '', label: 'Link / Unlink Incident…' },
                            ...projectIncidents.map((inc) => ({
                              value: inc.id,
                              label: `${
                                vendor.linkedIncidentIds.includes(inc.id) ? '✓ Unlink: ' : '+ Link: '
                              }${inc.title.slice(0, 36)}`,
                            })),
                          ]}
                          containerClassName="w-52"
                        />
                      </div>

                      {linkedIncs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {linkedIncs.map((inc) => (
                            <Badge
                              key={inc.id}
                              variant={
                                inc.severity === 'critical' || inc.severity === 'high'
                                  ? 'danger'
                                  : 'warning'
                              }
                              size="sm"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              <span>{inc.title}</span>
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
                    <div
                      className="space-y-2 pt-2"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Operational Notes
                        </span>
                        {noteDrafts[vendor.id] !== undefined &&
                          noteDrafts[vendor.id] !== vendor.operationalNotes && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                if (!activeProject) return;
                                updateVendor(activeProject.id, {
                                  ...vendor,
                                  operationalNotes: noteDraft,
                                });
                                toast({
                                  title: 'Vendor notes saved',
                                  variant: 'success',
                                  durationMs: 2000,
                                });
                              }}
                            >
                              Save Notes
                            </Button>
                          )}
                      </div>
                      <Textarea
                        rows={2}
                        value={noteDraft}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [vendor.id]: e.target.value }))
                        }
                        placeholder="Internal logistics & readiness notes..."
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </TabPanel>

      {/* ADD / EDIT VOLUNTEER DIALOG */}
      <Dialog
        open={volDialogOpen}
        onClose={() => setVolDialogOpen(false)}
        size="md"
        title={editingVolunteer ? `Edit Volunteer — ${editingVolunteer.name}` : 'Add Volunteer'}
        description={`Assign team, hall coverage, and contact details for ${activeProject?.title || 'this event'}.`}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setVolDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="volunteer-form" variant="primary" size="sm">
              {editingVolunteer ? 'Save Changes' : 'Add Volunteer'}
            </Button>
          </>
        }
      >
        <form id="volunteer-form" onSubmit={handleSaveVolunteer} className="space-y-3.5">
          <Input
            label="Full Name"
            required
            value={volName}
            onChange={(e) => setVolName(e.target.value)}
            placeholder="e.g. Aarav Deshmukh"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Role"
              value={volRole}
              onChange={(e) => setVolRole(e.target.value)}
              placeholder="e.g. Stage Lead"
            />
            <Select
              label="Team"
              value={volTeam}
              onChange={(e) => setVolTeam(e.target.value)}
              options={uniqueTeams.map((t) => ({ value: t, label: t }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Hall Assignment"
              value={volHall}
              onChange={(e) => setVolHall(e.target.value)}
              options={[
                ...uniqueHalls.map((h) => ({ value: h, label: h })),
                { value: 'All Zones', label: 'All Zones' },
              ]}
            />
            <Select
              label="Availability"
              value={volAvailability}
              onChange={(e) => setVolAvailability(e.target.value as Volunteer['availability'])}
              options={[
                { value: 'available', label: 'Available' },
                { value: 'busy', label: 'Busy' },
                { value: 'off_duty', label: 'Off Duty' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Phone"
              value={volPhone}
              onChange={(e) => setVolPhone(e.target.value)}
              placeholder="+91 98000 00000"
            />
            <Input
              type="email"
              label="Email"
              value={volEmail}
              onChange={(e) => setVolEmail(e.target.value)}
              placeholder="volunteer@event.org"
            />
          </div>
        </form>
      </Dialog>

      {/* ADD / EDIT VENDOR DIALOG */}
      <Dialog
        open={venDialogOpen}
        onClose={() => setVenDialogOpen(false)}
        size="lg"
        title={editingVendor ? `Edit Vendor — ${editingVendor.name}` : 'Register Vendor'}
        description={`Track delivery status, requirements, and contact details for ${activeProject?.title || 'this event'}.`}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setVenDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="vendor-form" variant="primary" size="sm">
              {editingVendor ? 'Save Changes' : 'Save Vendor'}
            </Button>
          </>
        }
      >
        <form id="vendor-form" onSubmit={handleSaveVendor} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Vendor Name"
              required
              value={venName}
              onChange={(e) => setVenName(e.target.value)}
              placeholder="e.g. Bharat AV Rentals"
            />
            <Select
              label="Service Category"
              value={venCategory}
              onChange={(e) => setVenCategory(e.target.value)}
              options={vendorCategories.map((c) => ({ value: c, label: c }))}
            />
            <Select
              label="Delivery Status"
              value={venStatus}
              onChange={(e) => setVenStatus(e.target.value as Vendor['deliveryStatus'])}
              options={Object.entries(DELIVERY_STATUS_META).map(([value, meta]) => ({
                value,
                label: meta.label,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Contact Name"
              value={venContactName}
              onChange={(e) => setVenContactName(e.target.value)}
              placeholder="On-site lead"
            />
            <Input
              label="Phone"
              value={venPhone}
              onChange={(e) => setVenPhone(e.target.value)}
              placeholder="+91 98000 00000"
            />
            <Input
              type="email"
              label="Email"
              value={venEmail}
              onChange={(e) => setVenEmail(e.target.value)}
              placeholder="ops@vendor.in"
            />
          </div>

          <Input
            label="Assigned Hall / Location"
            value={venLocation}
            onChange={(e) => setVenLocation(e.target.value)}
            placeholder="e.g. Kalam Grand Auditorium"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Textarea
              label="Outstanding Requirements (one per line)"
              rows={3}
              value={venReqText}
              onChange={(e) => setVenReqText(e.target.value)}
              placeholder="HDMI 2.1 matrix&#10;Spare wireless lapel mic"
            />
            <Textarea
              label="Operational Notes"
              rows={3}
              value={venNotes}
              onChange={(e) => setVenNotes(e.target.value)}
              placeholder="Gate access, load-in window, backup gear..."
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
