'use client';

import React, { useState, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Vendor } from '@/lib/types';
import {
  Truck,
  Plus,
  Search,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Phone,
  Mail,
  User,
  X,
  Link2,
} from 'lucide-react';

const DELIVERY_STATUS_META: Record<
  Vendor['deliveryStatus'],
  { label: string; badgeClass: string }
> = {
  scheduled: { label: 'Scheduled', badgeClass: 'badge-neutral' },
  in_transit: { label: 'In Transit', badgeClass: 'badge-warning' },
  delivered: { label: 'Delivered', badgeClass: 'badge-accent' },
  delayed: { label: 'Delayed', badgeClass: 'badge-warning' },
  issue: { label: 'Operational Issue', badgeClass: 'badge-error' },
};

export function VendorManager() {
  const { projects, selectedProjectId, incidents, addVendor, updateVendor } = useEchoFrame();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const vendors = activeProject?.vendors || [];
  const projectIncidents = useMemo(
    () => incidents.filter((inc) => !selectedProjectId || inc.projectId === selectedProjectId),
    [incidents, selectedProjectId]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterDelivery, setFilterDelivery] = useState<'all' | Vendor['deliveryStatus']>('all');

  const [showAddVendor, setShowAddVendor] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('AV/Projector');
  const [newContactName, setNewContactName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newStatus, setNewStatus] = useState<Vendor['deliveryStatus']>('scheduled');
  const [newReq, setNewReq] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Per-vendor inline requirement & note drafts
  const [reqInputs, setReqInputs] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const categories = useMemo(() => {
    const set = new Set<string>(['AV/Projector', 'Catering', 'Fiber Wi-Fi', 'Signage', 'Power & Backup']);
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

  const stats = useMemo(() => {
    const delivered = vendors.filter((v) => v.deliveryStatus === 'delivered').length;
    const attention = vendors.filter(
      (v) => v.deliveryStatus === 'delayed' || v.deliveryStatus === 'issue'
    ).length;
    const totalReqs = vendors.reduce((acc, v) => acc + (v.outstandingRequirements?.length || 0), 0);
    return { total: vendors.length, delivered, attention, totalReqs };
  }, [vendors]);

  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !activeProject) return;

    addVendor(activeProject.id, {
      name: newName.trim(),
      serviceCategory: newCategory,
      contactName: newContactName.trim() || 'Operations Desk',
      phone: newPhone.trim() || '+91 98000 00000',
      email: newEmail.trim() || 'ops@vendor.in',
      assignedLocation: newLocation.trim() || 'Main Venue',
      deliveryStatus: newStatus,
      outstandingRequirements: newReq
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      linkedIncidentIds: [],
      operationalNotes: newNotes.trim(),
    });

    setNewName('');
    setNewContactName('');
    setNewPhone('');
    setNewEmail('');
    setNewLocation('');
    setNewReq('');
    setNewNotes('');
    setShowAddVendor(false);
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
  };

  const handleRemoveRequirement = (vendor: Vendor, idx: number) => {
    if (!activeProject) return;
    updateVendor(activeProject.id, {
      ...vendor,
      outstandingRequirements: vendor.outstandingRequirements.filter((_, i) => i !== idx),
    });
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
  };

  return (
    <div className="space-y-4">
      {/* Header & Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Total Vendors</div>
            <div className="text-lg font-bold text-white mt-0.5">{stats.total}</div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Delivered</div>
            <div className="text-lg font-bold mt-0.5" style={{ color: 'var(--accent)' }}>
              {stats.delivered}
            </div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Delayed / Issues</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">{stats.attention}</div>
          </div>
          <div className="surface-1 rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Open Requirements</div>
            <div className="text-lg font-bold text-white mt-0.5">{stats.totalReqs}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddVendor((v) => !v)}
          className="btn-primary self-start lg:self-auto text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Vendor</span>
        </button>
      </div>

      {/* Add Vendor Form */}
      {showAddVendor && (
        <form
          onSubmit={handleAddVendor}
          className="rounded-xl p-4 space-y-3"
          style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-strong)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">Register Operational Vendor</h3>
            <button type="button" onClick={() => setShowAddVendor(false)} className="text-zinc-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Vendor Name *"
              className="input-field text-xs py-1.5"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="input-field text-xs py-1.5"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as Vendor['deliveryStatus'])}
              className="input-field text-xs py-1.5"
            >
              <option value="scheduled">Scheduled</option>
              <option value="in_transit">In Transit</option>
              <option value="delivered">Delivered</option>
              <option value="delayed">Delayed</option>
              <option value="issue">Operational Issue</option>
            </select>
            <input
              type="text"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              placeholder="On-site Contact Name"
              className="input-field text-xs py-1.5"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Contact Phone"
              className="input-field text-xs py-1.5"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Contact Email"
              className="input-field text-xs py-1.5"
            />
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Assigned Hall / Location"
              className="input-field text-xs py-1.5 sm:col-span-3"
            />
            <textarea
              rows={2}
              value={newReq}
              onChange={(e) => setNewReq(e.target.value)}
              placeholder="Outstanding requirements (one per line)..."
              className="input-field text-xs py-1.5 sm:col-span-2"
            />
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Operational notes..."
              className="input-field text-xs py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddVendor(false)} className="btn-secondary text-xs py-1 px-3">
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs py-1 px-3">
              Save Vendor
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div
        className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg"
        style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vendor, contact, location, notes..."
            className="input-field pl-8 py-1.5 text-xs"
          />
        </div>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="input-field w-auto py-1.5 px-2.5 text-xs"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={filterDelivery}
          onChange={(e) => setFilterDelivery(e.target.value as 'all' | Vendor['deliveryStatus'])}
          className="input-field w-auto py-1.5 px-2.5 text-xs"
        >
          <option value="all">All Delivery Statuses</option>
          {Object.entries(DELIVERY_STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {/* Vendor Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredVendors.length === 0 ? (
          <div className="surface-1 rounded-xl p-8 text-center text-xs text-zinc-400 lg:col-span-2">
            No vendors match the selected filters.
          </div>
        ) : (
          filteredVendors.map((vendor) => {
            const statusMeta = DELIVERY_STATUS_META[vendor.deliveryStatus];
            const linkedIncidents = projectIncidents.filter((inc) =>
              vendor.linkedIncidentIds.includes(inc.id)
            );
            const currentNoteDraft =
              noteDrafts[vendor.id] !== undefined ? noteDrafts[vendor.id] : vendor.operationalNotes;

            return (
              <div
                key={vendor.id}
                className="rounded-xl p-5 space-y-4"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: `1px solid ${
                    vendor.deliveryStatus === 'issue'
                      ? 'rgba(239, 68, 68, 0.3)'
                      : vendor.deliveryStatus === 'delayed'
                      ? 'rgba(245, 158, 11, 0.3)'
                      : 'var(--border-default)'
                  }`,
                }}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Truck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <h3 className="text-sm font-semibold text-white">{vendor.name}</h3>
                      <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                        {vendor.serviceCategory}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 flex items-center gap-1.5 mt-1">
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      <span>{vendor.assignedLocation}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`badge ${statusMeta.badgeClass}`} style={{ fontSize: '10px' }}>
                      {statusMeta.label}
                    </span>
                    <select
                      value={vendor.deliveryStatus}
                      onChange={(e) =>
                        activeProject &&
                        updateVendor(activeProject.id, {
                          ...vendor,
                          deliveryStatus: e.target.value as Vendor['deliveryStatus'],
                        })
                      }
                      className="input-field py-1 px-2 text-[10px] w-auto"
                    >
                      {Object.entries(DELIVERY_STATUS_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Contact Directory Info (Read-only operational reference, no external comms) */}
                <div
                  className="rounded-lg p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]"
                  style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-1.5 text-zinc-200">
                    <User className="h-3 w-3 text-zinc-500 shrink-0" />
                    <span className="truncate">{vendor.contactName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-300 font-mono">
                    <Phone className="h-3 w-3 text-zinc-500 shrink-0" />
                    <span className="truncate">{vendor.phone}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Mail className="h-3 w-3 text-zinc-500 shrink-0" />
                    <span className="truncate">{vendor.email}</span>
                  </div>
                </div>

                {/* Outstanding Requirements */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                      <ClipboardList className="h-3 w-3" />
                      Outstanding Requirements ({vendor.outstandingRequirements.length})
                    </span>
                  </div>

                  {vendor.outstandingRequirements.length === 0 ? (
                    <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> All deliverables fulfilled.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {vendor.outstandingRequirements.map((req, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-2 text-xs text-zinc-200 px-2.5 py-1.5 rounded bg-zinc-900/70 border border-zinc-800"
                        >
                          <span>{req}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRequirement(vendor, idx)}
                            className="text-[10px] text-emerald-400 hover:text-emerald-300 shrink-0"
                            title="Mark requirement fulfilled"
                          >
                            Done
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={reqInputs[vendor.id] || ''}
                      onChange={(e) =>
                        setReqInputs((prev) => ({ ...prev, [vendor.id]: e.target.value }))
                      }
                      placeholder="Add outstanding requirement..."
                      className="input-field py-1 px-2 text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddRequirement(vendor)}
                      disabled={!(reqInputs[vendor.id] || '').trim()}
                      className="btn-secondary py-1 px-2.5 text-[11px]"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Linked Incidents */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                      <Link2 className="h-3 w-3" />
                      Linked Incidents ({linkedIncidents.length})
                    </span>
                    <select
                      value=""
                      onChange={(e) => handleToggleIncidentLink(vendor, e.target.value)}
                      className="input-field py-0.5 px-2 text-[10px] w-auto"
                    >
                      <option value="">Link / Unlink Incident…</option>
                      {projectIncidents.map((inc) => (
                        <option key={inc.id} value={inc.id}>
                          {vendor.linkedIncidentIds.includes(inc.id) ? '✓ Unlink: ' : '+ Link: '}
                          {inc.id} — {inc.title.slice(0, 32)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {linkedIncidents.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedIncidents.map((inc) => (
                        <span
                          key={inc.id}
                          className="badge badge-warning flex items-center gap-1"
                          style={{ fontSize: '10px' }}
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                          <span className="font-mono">{inc.id}</span>: {inc.title.slice(0, 36)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">No linked incidents.</p>
                  )}
                </div>

                {/* Operational Notes */}
                <div className="space-y-1.5 pt-2 border-t border-zinc-800/70">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Operational Notes
                    </span>
                    {noteDrafts[vendor.id] !== undefined &&
                      noteDrafts[vendor.id] !== vendor.operationalNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!activeProject) return;
                            updateVendor(activeProject.id, {
                              ...vendor,
                              operationalNotes: currentNoteDraft,
                            });
                          }}
                          className="text-[10px] font-semibold text-emerald-400 hover:underline"
                        >
                          Save Notes
                        </button>
                      )}
                  </div>
                  <textarea
                    rows={2}
                    value={currentNoteDraft}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [vendor.id]: e.target.value }))
                    }
                    placeholder="Internal logistics & readiness notes..."
                    className="input-field text-xs py-1.5"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
