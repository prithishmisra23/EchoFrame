'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { computeBudgetSummary } from '@/lib/selectors';
import type { BudgetItem } from '@/lib/types';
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
  AlertTriangle,
  Calculator,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  IndianRupee,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react';

const BUDGET_CATEGORIES = [
  'Decoration',
  'Catering',
  'Photography',
  'Videography',
  'Sound',
  'Lighting',
  'Furniture',
  'Flowers',
  'Transportation',
  'Entertainment',
  'Security',
  'Venue',
  'AV/Tech',
  'Hospitality',
  'Other',
];

const PAYMENT_STATUS_META: Record<
  BudgetItem['paymentStatus'],
  { label: string; variant: BadgeVariant }
> = {
  unpaid: { label: 'Unpaid', variant: 'danger' },
  advance_paid: { label: 'Advance Paid', variant: 'warning' },
  partial: { label: 'Partially Paid', variant: 'info' },
  paid: { label: 'Paid in Full', variant: 'success' },
};

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function BudgetManager() {
  const auth = useOptionalAuth();
  const {
    getVisibleProjectsForUser,
    selectedProjectId,
    setSelectedProjectId,
    addBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
  } = useEchoFrame();
  const { toast } = useToast();

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const activeProject =
    visibleProjects.find((p) => p.id === selectedProjectId) || visibleProjects[0];

  const summary = useMemo(() => computeBudgetSummary(activeProject), [activeProject]);
  const budgetItems = useMemo(() => activeProject?.budgetItems || [], [activeProject?.budgetItems]);
  const vendors = useMemo(() => activeProject?.vendors || [], [activeProject?.vendors]);

  const [ledgerView, setLedgerView] = useState<'all' | 'estimates' | 'transactions'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPayment, setFilterPayment] = useState<'all' | BudgetItem['paymentStatus']>('all');

  // Add / Edit Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Venue');
  const [formVendorId, setFormVendorId] = useState('');
  const [formVendorName, setFormVendorName] = useState('');
  const [formEstimatedCost, setFormEstimatedCost] = useState('');
  const [formQuotedAmount, setFormQuotedAmount] = useState('');
  const [formActualCost, setFormActualCost] = useState('');
  const [formAdvancePaid, setFormAdvancePaid] = useState('');
  const [formPaymentStatus, setFormPaymentStatus] =
    useState<BudgetItem['paymentStatus']>('unpaid');
  const [formDueDate, setFormDueDate] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<BudgetItem | null>(null);

  const filteredItems = useMemo(() => {
    return budgetItems.filter((item) => {
      if (filterCategory !== 'all' && item.category.toLowerCase() !== filterCategory.toLowerCase()) {
        return false;
      }
      if (filterPayment !== 'all' && item.paymentStatus !== filterPayment) {
        return false;
      }
      if (ledgerView === 'transactions') {
        const hasPaymentActivity =
          (item.actualCost ?? 0) > 0 ||
          (item.advancePaid ?? 0) > 0 ||
          item.paymentStatus !== 'unpaid';
        if (!hasPaymentActivity) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.title} ${item.category} ${item.vendorName || ''} ${item.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [budgetItems, filterCategory, filterPayment, ledgerView, searchQuery]);

  const unlinkedVendorQuotes = useMemo(() => {
    const linkedIds = new Set(
      budgetItems.map((b) => b.vendorId).filter((id): id is string => Boolean(id))
    );
    return vendors.filter((v) => !linkedIds.has(v.id) && typeof v.quotationAmount === 'number');
  }, [budgetItems, vendors]);

  const openCreateDialog = () => {
    setEditingItem(null);
    setFormTitle('');
    setFormCategory('Venue');
    setFormVendorId('');
    setFormVendorName('');
    setFormEstimatedCost('');
    setFormQuotedAmount('');
    setFormActualCost('');
    setFormAdvancePaid('');
    setFormPaymentStatus('unpaid');
    setFormDueDate('');
    setFormNotes('');
    setDialogOpen(true);
  };

  const openEditDialog = (item: BudgetItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormCategory(item.category);
    setFormVendorId(item.vendorId || '');
    setFormVendorName(item.vendorName || '');
    setFormEstimatedCost(String(item.estimatedCost ?? 0));
    setFormQuotedAmount(item.quotedAmount !== undefined ? String(item.quotedAmount) : '');
    setFormActualCost(item.actualCost !== undefined ? String(item.actualCost) : '');
    setFormAdvancePaid(item.advancePaid !== undefined ? String(item.advancePaid) : '');
    setFormPaymentStatus(item.paymentStatus);
    setFormDueDate(item.dueDate || '');
    setFormNotes(item.notes || '');
    setDialogOpen(true);
  };

  const handleVendorSelect = (vendorId: string) => {
    setFormVendorId(vendorId);
    const matched = vendors.find((v) => v.id === vendorId);
    if (matched) {
      setFormVendorName(matched.name);
      if (typeof matched.quotationAmount === 'number' && !formQuotedAmount) {
        setFormQuotedAmount(String(matched.quotationAmount));
      }
      if (matched.serviceCategory && !editingItem) {
        setFormCategory(matched.serviceCategory);
      }
    }
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !formTitle.trim()) return;

    const estimatedCost = Number(formEstimatedCost) || 0;
    const quotedAmount = formQuotedAmount.trim() ? Number(formQuotedAmount) : undefined;
    const actualCost = formActualCost.trim() ? Number(formActualCost) : undefined;
    const advancePaid = formAdvancePaid.trim() ? Number(formAdvancePaid) : undefined;

    if (editingItem) {
      updateBudgetItem(activeProject.id, {
        ...editingItem,
        title: formTitle.trim(),
        category: formCategory,
        vendorId: formVendorId || undefined,
        vendorName: formVendorName.trim() || undefined,
        estimatedCost,
        quotedAmount,
        actualCost,
        advancePaid,
        paymentStatus: formPaymentStatus,
        dueDate: formDueDate.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      toast({
        title: 'Budget item updated',
        description: `${formTitle.trim()} saved.`,
        variant: 'success',
      });
    } else {
      addBudgetItem(activeProject.id, {
        title: formTitle.trim(),
        category: formCategory,
        vendorId: formVendorId || undefined,
        vendorName: formVendorName.trim() || undefined,
        estimatedCost,
        quotedAmount,
        actualCost,
        advancePaid,
        paymentStatus: formPaymentStatus,
        dueDate: formDueDate.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      toast({
        title: 'Budget item added',
        description: `${formTitle.trim()} recorded.`,
        variant: 'success',
      });
    }

    setDialogOpen(false);
  };

  if (!activeProject) {
    return (
      <EmptyState
        icon={<Wallet className="h-5 w-5" />}
        title="No event selected"
        description="Create or select an event to track budget estimates, vendor quotes, advances, and actual payments."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-heading flex items-center gap-2">
            <Wallet className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>Budget &amp; Financial Ledger</span>
          </h1>
          <p className="text-body mt-1">
            Separate planning estimates and vendor quotations from verified actual expenditures, advances, and outstanding balances.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Select
            aria-label="Select event for budget manager"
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
            Add Budget Line
          </Button>
        </div>
      </div>

      {/* 6 KPI Summary Cards (Estimates/Quotes vs Actuals/Payments) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Estimated Budget"
          value={formatInr(summary.estimatedTotal)}
          subtitle={
            summary.totalBudgetCap > summary.estimatedTotal
              ? `Cap: ${formatInr(summary.totalBudgetCap)}`
              : `${summary.itemCount} line items`
          }
          status="info"
          icon={<Calculator className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Vendor Quotations"
          value={formatInr(summary.quotedTotal)}
          subtitle={
            unlinkedVendorQuotes.length > 0
              ? `Includes ${unlinkedVendorQuotes.length} vendor quote(s)`
              : 'Committed vendor quotes'
          }
          status="neutral"
          icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Actual Expenditure"
          value={formatInr(summary.actualExpenditure)}
          subtitle="Recorded actual spend"
          status={summary.actualExpenditure > summary.totalBudgetCap && summary.totalBudgetCap > 0 ? 'danger' : 'info'}
          icon={<Receipt className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Advance Paid"
          value={formatInr(summary.advancePaid)}
          subtitle="Paid to date"
          status="success"
          icon={<CreditCard className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Outstanding Payments"
          value={formatInr(summary.outstandingPayments)}
          subtitle="Remaining payables"
          status={summary.outstandingPayments > 0 ? 'warning' : 'success'}
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Remaining Budget"
          value={formatInr(summary.remainingBudget)}
          subtitle="Cap minus actual spend"
          status={summary.remainingBudget < 0 ? 'danger' : 'success'}
          icon={<IndianRupee className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Clear Visual Separation Banner: Planning Quotes vs Paid Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card padding="md">
          <CardHeader
            title="Estimates & Vendor Quotes (Planning)"
            subtitle="Non-cash projections and vendor proposals before payment"
            icon={<Calculator className="h-4 w-4" />}
            action={<Badge variant="info" size="sm">Planning Only</Badge>}
          />
          <CardContent className="grid grid-cols-2 gap-3 text-xs">
            <div
              className="rounded-[8px] p-3"
              style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
            >
              <div style={{ color: 'var(--text-tertiary)' }}>Planned Estimates</div>
              <div className="text-base font-semibold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(summary.estimatedTotal)}
              </div>
            </div>
            <div
              className="rounded-[8px] p-3"
              style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
            >
              <div style={{ color: 'var(--text-tertiary)' }}>Vendor Quotations</div>
              <div className="text-base font-semibold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(summary.quotedTotal)}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Actuals & Payment Ledger (Verified)"
            subtitle="Actual invoiced costs, advances remitted, and unpaid balances"
            icon={<CheckCircle2 className="h-4 w-4" />}
            action={<Badge variant="success" size="sm">Actual Ledger</Badge>}
          />
          <CardContent className="grid grid-cols-3 gap-3 text-xs">
            <div
              className="rounded-[8px] p-3"
              style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
            >
              <div style={{ color: 'var(--text-tertiary)' }}>Actual Spent</div>
              <div className="text-base font-semibold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(summary.actualExpenditure)}
              </div>
            </div>
            <div
              className="rounded-[8px] p-3"
              style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
            >
              <div style={{ color: 'var(--text-tertiary)' }}>Advance Paid</div>
              <div className="text-base font-semibold mt-1 tabular-nums" style={{ color: 'var(--status-success)' }}>
                {formatInr(summary.advancePaid)}
              </div>
            </div>
            <div
              className="rounded-[8px] p-3"
              style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
            >
              <div style={{ color: 'var(--text-tertiary)' }}>Outstanding</div>
              <div
                className="text-base font-semibold mt-1 tabular-nums"
                style={{
                  color:
                    summary.outstandingPayments > 0 ? 'var(--status-warning)' : 'var(--status-success)',
                }}
              >
                {formatInr(summary.outstandingPayments)}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* View Switch & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          size="sm"
          ariaLabel="Budget ledger view"
          value={ledgerView}
          onChange={(id) => setLedgerView(id as 'all' | 'estimates' | 'transactions')}
          items={[
            { id: 'all', label: 'Full Budget Ledger', badge: budgetItems.length },
            { id: 'estimates', label: 'Estimates & Quotes' },
            { id: 'transactions', label: 'Paid & Active Transactions' },
          ]}
        />
      </div>

      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search line item, category, vendor, or notes..."
        ariaLabel="Search budget items"
        resultCount={filteredItems.length}
        filters={
          <>
            <Select
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              containerClassName="w-40"
            >
              <option value="all">All Categories</option>
              {BUDGET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by payment status"
              value={filterPayment}
              onChange={(e) =>
                setFilterPayment(e.target.value as 'all' | BudgetItem['paymentStatus'])
              }
              containerClassName="w-44"
            >
              <option value="all">All Payment Statuses</option>
              {Object.entries(PAYMENT_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {/* Ledger Table */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="No budget items recorded"
          description="Add line items for venue, catering, decor, photography, sound, and track quotes separately from actual payments."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              Add Budget Line
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Line Item &amp; Vendor</TableHead>
              {ledgerView !== 'transactions' && <TableHead align="right">Estimated</TableHead>}
              {ledgerView !== 'transactions' && <TableHead align="right">Quoted</TableHead>}
              {ledgerView !== 'estimates' && <TableHead align="right">Actual Spend</TableHead>}
              {ledgerView !== 'estimates' && <TableHead align="right">Advance Paid</TableHead>}
              {ledgerView !== 'estimates' && <TableHead align="right">Outstanding</TableHead>}
              <TableHead>Payment Status</TableHead>
              <TableHead align="right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.map((item) => {
              const committed = item.actualCost ?? item.quotedAmount ?? item.estimatedCost ?? 0;
              const paid = item.advancePaid ?? 0;
              const outstanding = item.paymentStatus === 'paid' ? 0 : Math.max(0, committed - paid);
              const payMeta = PAYMENT_STATUS_META[item.paymentStatus];

              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="neutral" size="sm">
                          {item.category}
                        </Badge>
                        {item.vendorName && (
                          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {item.vendorName}
                          </span>
                        )}
                        {item.dueDate && (
                          <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                            Due {item.dueDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  {ledgerView !== 'transactions' && (
                    <TableCell align="right" className="font-mono text-xs tabular-nums">
                      {formatInr(item.estimatedCost || 0)}
                    </TableCell>
                  )}

                  {ledgerView !== 'transactions' && (
                    <TableCell align="right" className="font-mono text-xs tabular-nums">
                      {item.quotedAmount !== undefined ? formatInr(item.quotedAmount) : '—'}
                    </TableCell>
                  )}

                  {ledgerView !== 'estimates' && (
                    <TableCell align="right" className="font-mono text-xs tabular-nums font-semibold">
                      {item.actualCost !== undefined ? formatInr(item.actualCost) : '—'}
                    </TableCell>
                  )}

                  {ledgerView !== 'estimates' && (
                    <TableCell
                      align="right"
                      className="font-mono text-xs tabular-nums"
                      style={{ color: 'var(--status-success)' }}
                    >
                      {item.advancePaid !== undefined ? formatInr(item.advancePaid) : '—'}
                    </TableCell>
                  )}

                  {ledgerView !== 'estimates' && (
                    <TableCell
                      align="right"
                      className="font-mono text-xs tabular-nums"
                      style={{
                        color: outstanding > 0 ? 'var(--status-warning)' : 'var(--text-tertiary)',
                      }}
                    >
                      {formatInr(outstanding)}
                    </TableCell>
                  )}

                  <TableCell>
                    <div className="flex flex-col gap-1 min-w-[130px]">
                      <Badge variant={payMeta.variant} size="sm">
                        {payMeta.label}
                      </Badge>
                      <Select
                        aria-label={`Payment status for ${item.title}`}
                        value={item.paymentStatus}
                        onChange={(e) => {
                          const next = e.target.value as BudgetItem['paymentStatus'];
                          updateBudgetItem(activeProject.id, { ...item, paymentStatus: next });
                          toast({
                            title: 'Payment status updated',
                            description: `${item.title} → ${PAYMENT_STATUS_META[next].label}`,
                          });
                        }}
                        className="h-7 text-[11px]"
                      >
                        {Object.entries(PAYMENT_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </TableCell>

                  <TableCell align="right">
                    <div className="inline-flex items-center gap-1">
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
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* Unlinked Vendor Quotes Notice */}
      {unlinkedVendorQuotes.length > 0 && (
        <Card padding="sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div style={{ color: 'var(--text-secondary)' }}>
              <strong>Unlinked Vendor Quotations:</strong>{' '}
              {unlinkedVendorQuotes
                .map((v) => `${v.name} (${formatInr(v.quotationAmount || 0)})`)
                .join(', ')}{' '}
              — already reflected in the Vendor Quotations KPI.
            </div>
          </div>
        </Card>
      )}

      {/* Add / Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingItem ? `Edit Budget Line: ${editingItem.title}` : 'Add Budget Line Item'}
        description="Enter planning estimates separately from actual costs and paid advances."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="budget-form" variant="primary" size="sm">
              {editingItem ? 'Save Changes' : 'Add Budget Item'}
            </Button>
          </>
        }
      >
        <form
          id="budget-form"
          onSubmit={handleSaveItem}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <Input
            label="Line Item Title"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="e.g. Main Stage LED Wall & Sound Rig"
          />

          <Select
            label="Category"
            value={formCategory}
            onChange={(e) => setFormCategory(e.target.value)}
          >
            {BUDGET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <Select
            label="Link Existing Vendor (Optional)"
            value={formVendorId}
            onChange={(e) => handleVendorSelect(e.target.value)}
          >
            <option value="">— Select vendor —</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.serviceCategory})
              </option>
            ))}
          </Select>

          <Input
            label="Vendor / Payee Name"
            value={formVendorName}
            onChange={(e) => setFormVendorName(e.target.value)}
            placeholder="e.g. BharatAV Pro Systems"
          />

          <Input
            label="Estimated Budget (INR)"
            type="number"
            min="0"
            required
            value={formEstimatedCost}
            onChange={(e) => setFormEstimatedCost(e.target.value)}
            placeholder="e.g. 120000"
          />

          <Input
            label="Vendor Quotation Amount (INR)"
            type="number"
            min="0"
            value={formQuotedAmount}
            onChange={(e) => setFormQuotedAmount(e.target.value)}
            placeholder="Optional quote received"
          />

          <Input
            label="Actual Expenditure (INR)"
            type="number"
            min="0"
            value={formActualCost}
            onChange={(e) => setFormActualCost(e.target.value)}
            placeholder="Leave blank if not finalized"
          />

          <Input
            label="Advance / Amount Paid (INR)"
            type="number"
            min="0"
            value={formAdvancePaid}
            onChange={(e) => setFormAdvancePaid(e.target.value)}
            placeholder="0"
          />

          <Select
            label="Payment Status"
            value={formPaymentStatus}
            onChange={(e) => setFormPaymentStatus(e.target.value as BudgetItem['paymentStatus'])}
          >
            {Object.entries(PAYMENT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>

          <Input
            label="Due Date"
            type="date"
            value={formDueDate}
            onChange={(e) => setFormDueDate(e.target.value)}
          />

          <div className="sm:col-span-2">
            <Textarea
              label="Notes / Invoice Details"
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Milestone terms, GST notes, UTR/transaction ref..."
            />
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteBudgetItem(activeProject.id, deleteTarget.id);
            toast({
              title: 'Budget item deleted',
              description: `${deleteTarget.title} removed.`,
              variant: 'info',
            });
            setDeleteTarget(null);
          }
        }}
        title="Delete Budget Item?"
        description={`Remove "${deleteTarget?.title || 'this item'}" from the event budget ledger?`}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
