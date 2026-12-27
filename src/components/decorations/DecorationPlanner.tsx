'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { getAuthHeaders, useOptionalAuth } from '@/lib/auth';
import type { DecorationReferenceImage, DecorationRequirement } from '@/lib/types';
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
  CheckCircle2,
  Edit3,
  Eye,
  ImagePlus,
  Layers,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

const DECOR_AREAS = [
  { id: 'stage', label: 'Stage' },
  { id: 'entrance', label: 'Entrance' },
  { id: 'table', label: 'Table' },
  { id: 'floral', label: 'Floral' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'backdrop', label: 'Backdrop' },
  { id: 'seating', label: 'Seating' },
  { id: 'props', label: 'Props' },
  { id: 'other', label: 'Other' },
] as const;

const STATUS_META: Record<
  DecorationRequirement['status'],
  { label: string; variant: BadgeVariant }
> = {
  idea: { label: 'Idea / Concept', variant: 'neutral' },
  planned: { label: 'Planned', variant: 'info' },
  quoted: { label: 'Quoted', variant: 'warning' },
  approved: { label: 'Approved', variant: 'info' },
  ordered: { label: 'Sourced / Ordered', variant: 'accent' },
  setup_in_progress: { label: 'In Progress', variant: 'warning' },
  ready: { label: 'Installed & Verified', variant: 'success' },
};

const PRESET_PALETTES: Array<{ name: string; colors: string[] }> = [
  { name: 'Royal Marigold', colors: ['#B45309', '#F59E0B', '#FEF3C7', '#7C2D12'] },
  { name: 'Ivory & Sage', colors: ['#14532D', '#4D7C0F', '#ECFCCB', '#F8FAFC'] },
  { name: 'Midnight Summit', colors: ['#0F172A', '#3B82F6', '#38BDF8', '#E2E8F0'] },
  { name: 'Blush Rose', colors: ['#9D174D', '#F472B6', '#FCE7F3', '#FFF1F2'] },
];

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

function normalizeHex(val: string): string {
  const cleaned = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  return '#6366F1';
}

export function DecorationPlanner() {
  const auth = useOptionalAuth();
  const {
    getVisibleProjectsForUser,
    selectedProjectId,
    setSelectedProjectId,
    addDecorationItem,
    updateDecorationItem,
    deleteDecorationItem,
  } = useEchoFrame();
  const { toast } = useToast();

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const activeProject =
    visibleProjects.find((p) => p.id === selectedProjectId) || visibleProjects[0];

  const items = useMemo(() => activeProject?.decorationItems || [], [activeProject?.decorationItems]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterArea, setFilterArea] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | DecorationRequirement['status']>('all');

  // Create / Edit Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DecorationRequirement | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formArea, setFormArea] = useState('stage');
  const [formTheme, setFormTheme] = useState('');
  const [formPalette, setFormPalette] = useState<string[]>(['#4F46E5', '#F59E0B', '#F8FAFC']);
  const [newHexInput, setNewHexInput] = useState('#10B981');
  const [formItemsNeeded, setFormItemsNeeded] = useState('');
  const [formAssignee, setFormAssignee] = useState('');
  const [formStatus, setFormStatus] = useState<DecorationRequirement['status']>('planned');
  const [formDescription, setFormDescription] = useState('');
  const [formInternalNotes, setFormInternalNotes] = useState('');
  const [formEstimatedCost, setFormEstimatedCost] = useState('');
  const [formRefImages, setFormRefImages] = useState<DecorationReferenceImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Lightbox & Delete
  const [previewImage, setPreviewImage] = useState<DecorationReferenceImage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DecorationRequirement | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickUploadTargetRef = useRef<DecorationRequirement | null>(null);

  const assigneeOptions = useMemo(() => {
    const names = new Set<string>();
    (activeProject?.vendors || []).forEach((v) => names.add(v.name));
    (activeProject?.volunteers || []).forEach((v) => names.add(`${v.name} (${v.role})`));
    return Array.from(names);
  }, [activeProject]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterArea !== 'all' && item.areaName.toLowerCase() !== filterArea.toLowerCase()) {
        return false;
      }
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          item.title,
          item.areaName,
          item.theme,
          item.vendorName,
          item.notes,
          ...item.itemsNeeded,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterArea, filterStatus, searchQuery]);

  const stats = useMemo(() => {
    const readyCount = items.filter((i) => i.status === 'ready').length;
    const inProgressCount = items.filter(
      (i) => i.status === 'ordered' || i.status === 'setup_in_progress'
    ).length;
    const photoCount = items.reduce(
      (sum, i) => sum + (i.referenceImages?.length || 0),
      0
    );
    const activeTheme = items.find((i) => i.theme)?.theme || activeProject?.personalPlan?.theme || 'Not set';
    return { total: items.length, readyCount, inProgressCount, photoCount, activeTheme };
  }, [items, activeProject]);

  const uploadDecorationFile = async (file: File): Promise<DecorationReferenceImage | null> => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast({
        title: 'Unsupported image format',
        description: 'Please upload a PNG, JPEG, or WEBP reference photo.',
        variant: 'danger',
      });
      return null;
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      toast({
        title: 'Image too large',
        description: 'Reference photos must be 2MB or smaller.',
        variant: 'danger',
      });
      return null;
    }

    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/uploads/decoration', {
      method: 'POST',
      headers: { ...getAuthHeaders() },
      body: formData,
    });

    const data = (await res.json()) as {
      success?: boolean;
      image?: DecorationReferenceImage;
      error?: string;
    };

    if (!res.ok || !data.success || !data.image) {
      toast({
        title: 'Reference photo upload failed',
        description: data.error || 'Could not validate or upload image.',
        variant: 'danger',
      });
      return null;
    }

    return data.image;
  };

  const handleDialogFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      const uploaded: DecorationReferenceImage[] = [];
      for (const file of files) {
        const img = await uploadDecorationFile(file);
        if (img) uploaded.push(img);
      }
      if (uploaded.length > 0) {
        setFormRefImages((prev) => [...prev, ...uploaded]);
        toast({
          title: 'Reference photo uploaded',
          description: `${uploaded.length} image${uploaded.length > 1 ? 's' : ''} attached.`,
          variant: 'success',
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleQuickUploadForCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetItem = quickUploadTargetRef.current;
    if (!file || !targetItem || !activeProject) return;

    setUploadingItemId(targetItem.id);
    try {
      const img = await uploadDecorationFile(file);
      if (img) {
        updateDecorationItem(activeProject.id, {
          ...targetItem,
          referenceImages: [...(targetItem.referenceImages || []), img],
        });
        toast({
          title: 'Reference photo added',
          description: `${img.name} added to ${targetItem.title}.`,
          variant: 'success',
        });
      }
    } finally {
      setUploadingItemId(null);
      quickUploadTargetRef.current = null;
    }
  };

  const openCreateDialog = () => {
    setEditingItem(null);
    setFormTitle('');
    setFormArea('stage');
    setFormTheme(stats.activeTheme !== 'Not set' ? stats.activeTheme : '');
    setFormPalette(['#4F46E5', '#F59E0B', '#F8FAFC']);
    setFormItemsNeeded('');
    setFormAssignee('');
    setFormStatus('planned');
    setFormDescription('');
    setFormInternalNotes('');
    setFormEstimatedCost('');
    setFormRefImages([]);
    setDialogOpen(true);
  };

  const openEditDialog = (item: DecorationRequirement) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormArea(item.areaName.toLowerCase());
    setFormTheme(item.theme || '');
    setFormPalette(item.colorPalette && item.colorPalette.length > 0 ? item.colorPalette : ['#4F46E5']);
    setFormItemsNeeded(item.itemsNeeded.join('\n'));
    setFormAssignee(item.vendorName || '');
    setFormStatus(item.status);
    setFormDescription(item.notes || '');
    setFormInternalNotes(item.internalNotes || '');
    setFormEstimatedCost(item.estimatedCost !== undefined ? String(item.estimatedCost) : '');
    setFormRefImages(item.referenceImages || []);
    setDialogOpen(true);
  };

  const handleAddColor = () => {
    const hex = normalizeHex(newHexInput);
    if (!formPalette.includes(hex)) {
      setFormPalette((prev) => [...prev, hex]);
    }
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !formTitle.trim()) return;

    const matchedVendor = (activeProject.vendors || []).find(
      (v) => v.name.toLowerCase() === formAssignee.trim().toLowerCase()
    );
    const parsedItems = formItemsNeeded
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedCost = formEstimatedCost.trim() ? Number(formEstimatedCost) : undefined;

    if (editingItem) {
      updateDecorationItem(activeProject.id, {
        ...editingItem,
        title: formTitle.trim(),
        areaName: formArea,
        theme: formTheme.trim() || undefined,
        colorPalette: formPalette,
        itemsNeeded: parsedItems,
        vendorId: matchedVendor?.id,
        vendorName: formAssignee.trim() || undefined,
        estimatedCost: parsedCost,
        status: formStatus,
        notes: formDescription.trim() || undefined,
        internalNotes: formInternalNotes.trim() || undefined,
        referenceImages: formRefImages,
      });
      toast({
        title: 'Decoration item updated',
        description: `${formTitle.trim()} saved.`,
        variant: 'success',
      });
    } else {
      addDecorationItem(activeProject.id, {
        title: formTitle.trim(),
        areaName: formArea,
        theme: formTheme.trim() || undefined,
        colorPalette: formPalette,
        itemsNeeded: parsedItems,
        vendorId: matchedVendor?.id,
        vendorName: formAssignee.trim() || undefined,
        estimatedCost: parsedCost,
        status: formStatus,
        notes: formDescription.trim() || undefined,
        internalNotes: formInternalNotes.trim() || undefined,
        referenceImages: formRefImages,
      });
      toast({
        title: 'Decoration plan added',
        description: `${formTitle.trim()} added to ${activeProject.title}.`,
        variant: 'success',
      });
    }

    setDialogOpen(false);
  };

  if (!activeProject) {
    return (
      <EmptyState
        icon={<Palette className="h-5 w-5" />}
        title="No event selected"
        description="Create or select an event to plan themes, colour palettes, decor zones, and reference photos."
      />
    );
  }

  return (
    <div className="space-y-6">
      <input
        ref={quickFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handleQuickUploadForCard(e)}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-heading flex items-center gap-2">
            <Palette className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>Decoration Planner</span>
          </h1>
          <p className="text-body mt-1">
            Plan themes, visual colour palettes, zone setups, vendor assignments, installation status, and reference photo moodboards.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Select
            aria-label="Select event for decoration planner"
            value={activeProject.id}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            containerClassName="w-56"
            className="h-8 text-xs"
          >
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>

          <Button
            variant="primary"
            size="sm"
            onClick={openCreateDialog}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Add Decor Zone
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Decoration Zones"
          value={stats.total}
          subtitle={stats.activeTheme !== 'Not set' ? `Theme: ${stats.activeTheme}` : 'Set an event theme'}
          status="info"
          icon={<Layers className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Sourced & In Progress"
          value={stats.inProgressCount}
          subtitle="Ordered or installing on-site"
          status={stats.inProgressCount > 0 ? 'warning' : 'neutral'}
          icon={<Sparkles className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Installed & Verified"
          value={`${stats.readyCount}/${stats.total}`}
          subtitle="Ready for event day"
          status={stats.readyCount > 0 && stats.readyCount === stats.total ? 'success' : 'neutral'}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Reference Photos"
          value={stats.photoCount}
          subtitle="Validated moodboard uploads"
          status="info"
          icon={<ImagePlus className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Filter Bar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search decoration title, theme, vendor, or items..."
        ariaLabel="Search decoration plans"
        resultCount={filteredItems.length}
        filters={
          <>
            <Select
              aria-label="Filter by area"
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              containerClassName="w-40"
            >
              <option value="all">All Areas</option>
              {DECOR_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by installation status"
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'all' | DecorationRequirement['status'])
              }
              containerClassName="w-48"
            >
              <option value="all">All Statuses</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {/* Decoration Cards */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Palette className="h-5 w-5" />}
          title="No decoration requirements yet"
          description="Create your first stage, entrance, floral, or lighting concept with colour swatches and reference photo uploads."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              Create Decoration Plan
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const statusMeta = STATUS_META[item.status] || STATUS_META.planned;
            const areaLabel =
              DECOR_AREAS.find((a) => a.id === item.areaName.toLowerCase())?.label || item.areaName;
            const refImages = item.referenceImages || [];

            return (
              <Card key={item.id} padding="md" className="space-y-4">
                <CardHeader
                  title={
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>{item.title}</span>
                      <Badge variant="neutral" size="sm">
                        {areaLabel}
                      </Badge>
                    </div>
                  }
                  subtitle={item.theme ? `Theme: ${item.theme}` : 'Custom zone setup'}
                  action={
                    <div className="flex items-center gap-1.5">
                      <Badge variant={statusMeta.variant} size="sm" dot>
                        {statusMeta.label}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(item)}
                        aria-label={`Edit ${item.title}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--status-danger)' }} />
                      </Button>
                    </div>
                  }
                />

                <CardContent className="space-y-3.5">
                  {/* Colour Palette Swatches */}
                  {item.colorPalette && item.colorPalette.length > 0 && (
                    <div className="space-y-1.5">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        Colour Palette
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.colorPalette.map((hex) => (
                          <div
                            key={hex}
                            className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-[11px] font-mono"
                            style={{
                              background: 'var(--bg-surface-0)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                              aria-hidden="true"
                            />
                            <span>{hex}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Description & Items Needed */}
                  {item.notes && (
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {item.notes}
                    </p>
                  )}

                  {item.itemsNeeded.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.itemsNeeded.map((needed, idx) => (
                        <Badge key={`${needed}-${idx}`} variant="neutral" size="sm">
                          {needed}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {/* Assignment & Quick Status Update */}
                  <div
                    className="rounded-[10px] p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                        Assigned Vendor / Member
                      </div>
                      <div className="font-medium mt-0.5" style={{ color: 'var(--text-primary)' }}>
                        {item.vendorName || 'Unassigned'}
                      </div>
                    </div>
                    <div>
                      <Select
                        label="Installation Status"
                        value={item.status}
                        onChange={(e) => {
                          const next = e.target.value as DecorationRequirement['status'];
                          updateDecorationItem(activeProject.id, { ...item, status: next });
                          toast({
                            title: 'Status updated',
                            description: `${item.title} → ${STATUS_META[next].label}`,
                          });
                        }}
                        className="h-7 text-xs"
                      >
                        {Object.entries(STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  {/* Reference Photo Gallery */}
                  <div
                    className="space-y-2 pt-2"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        Reference Photos ({refImages.length})
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={uploadingItemId === item.id}
                        leftIcon={<Upload className="h-3 w-3" />}
                        onClick={() => {
                          quickUploadTargetRef.current = item;
                          quickFileInputRef.current?.click();
                        }}
                      >
                        Upload Photo
                      </Button>
                    </div>

                    {refImages.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        No reference photos attached yet (PNG, JPEG, WEBP up to 2MB).
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {refImages.map((img) => (
                          <div
                            key={img.id}
                            className="group relative rounded-[8px] overflow-hidden aspect-square"
                            style={{
                              background: 'var(--bg-surface-0)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.dataUrl}
                              alt={img.name}
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewImage(img)}
                                aria-label={`Preview ${img.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-slate-900 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateDecorationItem(activeProject.id, {
                                    ...item,
                                    referenceImages: refImages.filter((r) => r.id !== img.id),
                                  });
                                }}
                                aria-label={`Remove ${img.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Decoration Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingItem ? `Edit Decoration: ${editingItem.title}` : 'Add Decoration Plan'}
        description="Configure area, theme, hex colour palette, assigned vendor/member, and upload reference photos."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="decoration-form" variant="primary" size="sm">
              {editingItem ? 'Save Changes' : 'Save Decoration Plan'}
            </Button>
          </>
        }
      >
        <form id="decoration-form" onSubmit={handleSaveItem} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Zone / Requirement Title"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g. Main Stage Floral Arch & LED Frame"
            />

            <Select
              label="Area"
              value={formArea}
              onChange={(e) => setFormArea(e.target.value)}
            >
              {DECOR_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>

            <Input
              label="Event Theme"
              value={formTheme}
              onChange={(e) => setFormTheme(e.target.value)}
              placeholder="e.g. Modern Botanical Gold"
            />

            <Select
              label="Installation Status"
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value as DecorationRequirement['status'])}
            >
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>

            <div>
              <Input
                label="Assigned Vendor / Team Member"
                list="decor-assignees"
                value={formAssignee}
                onChange={(e) => setFormAssignee(e.target.value)}
                placeholder="Select vendor or type member name..."
              />
              <datalist id="decor-assignees">
                {assigneeOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <Input
              label="Estimated Cost (INR, Optional)"
              type="number"
              min="0"
              value={formEstimatedCost}
              onChange={(e) => setFormEstimatedCost(e.target.value)}
              placeholder="e.g. 65000"
            />
          </div>

          {/* Visual Colour Palette + Hex Editor */}
          <div
            className="rounded-[10px] p-3.5 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Colour Palette Swatches &amp; Hex Editor
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PALETTES.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setFormPalette(preset.colors)}
                    className="rounded-[6px] px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-2)]"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {formPalette.map((hex) => (
                <div
                  key={hex}
                  className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-xs font-mono"
                  style={{
                    background: 'var(--bg-surface-1)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                  <span>{hex}</span>
                  <button
                    type="button"
                    onClick={() => setFormPalette((prev) => prev.filter((c) => c !== hex))}
                    aria-label={`Remove color ${hex}`}
                    className="ml-0.5 text-[var(--text-tertiary)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="color"
                aria-label="Pick swatch color"
                value={normalizeHex(newHexInput)}
                onChange={(e) => setNewHexInput(e.target.value.toUpperCase())}
                className="h-8 w-10 rounded cursor-pointer border border-[var(--border-default)] bg-transparent p-0.5"
              />
              <Input
                aria-label="Hex color code"
                value={newHexInput}
                onChange={(e) => setNewHexInput(e.target.value)}
                placeholder="#10B981"
                containerClassName="w-32"
                className="h-8 font-mono text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={handleAddColor}>
                Add Swatch
              </Button>
            </div>
          </div>

          <Textarea
            label="Description"
            rows={2}
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            placeholder="Visual styling notes, backdrop dimensions, lighting warmth..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Textarea
              label="Items / Props Needed (one per line)"
              rows={2}
              value={formItemsNeeded}
              onChange={(e) => setFormItemsNeeded(e.target.value)}
              placeholder="Marigold garlands (40m)&#10;Warm uplighters (12 units)"
            />
            <Textarea
              label="Internal Ops Notes (hidden from public portal)"
              rows={2}
              value={formInternalNotes}
              onChange={(e) => setFormInternalNotes(e.target.value)}
              placeholder="Load-in dock timing, rigging clearance..."
            />
          </div>

          {/* Reference Photo Upload in Dialog */}
          <div
            className="rounded-[10px] p-3.5 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Reference Photos ({formRefImages.length})
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  Uploaded via POST /api/uploads/decoration (PNG, JPEG, WEBP, max 2MB)
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-default hover:bg-[var(--bg-surface-2)]"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <Upload className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>{isUploading ? 'Uploading...' : 'Select Photo(s)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={isUploading}
                  onChange={(e) => void handleDialogFileUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            {formRefImages.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {formRefImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative rounded-[8px] overflow-hidden aspect-square border border-[var(--border-default)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.dataUrl} alt={img.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setFormRefImages((prev) => prev.filter((r) => r.id !== img.id))
                      }
                      aria-label={`Remove ${img.name}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </Dialog>

      {/* Lightbox Image Preview */}
      <Dialog
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.name || 'Reference Photo'}
        description={
          previewImage
            ? `${previewImage.mimeType} · ${Math.round(previewImage.sizeBytes / 1024)} KB`
            : undefined
        }
        size="xl"
      >
        {previewImage && (
          <div className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage.dataUrl}
              alt={previewImage.name}
              className="max-h-[70vh] rounded-[10px] object-contain"
            />
          </div>
        )}
      </Dialog>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteDecorationItem(activeProject.id, deleteTarget.id);
            toast({
              title: 'Decoration item deleted',
              description: `${deleteTarget.title} removed.`,
              variant: 'info',
            });
            setDeleteTarget(null);
          }
        }}
        title="Delete Decoration Plan?"
        description={`Remove "${deleteTarget?.title || 'this decoration item'}" and its attached reference photos?`}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
