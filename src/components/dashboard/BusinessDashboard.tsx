'use client';

import React, { useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import {
  computeBudgetSummary,
  computeBusinessMetrics,
  computeEventHealth,
  deriveEventLifecycleStatus,
  getOpenIncidents,
} from '@/lib/selectors';
import type { EchoFrameTab, EventLifecycleStatus } from '@/lib/types';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  KpiCard,
} from '@/components/ui';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Palette,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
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

export interface BusinessDashboardProps {
  onNavigateTab?: (tab: EchoFrameTab) => void;
}

export function BusinessDashboard({ onNavigateTab }: BusinessDashboardProps = {}) {
  const auth = useOptionalAuth();
  const {
    getVisibleProjectsForUser,
    clients,
    tasks,
    incidents,
    conflicts,
    setActiveTab,
    setSelectedProjectId,
  } = useEchoFrame();

  const navigate = (tab: EchoFrameTab) => {
    if (onNavigateTab) {
      onNavigateTab(tab);
    } else {
      setActiveTab(tab);
    }
  };

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const visibleProjectIds = useMemo(
    () => new Set(visibleProjects.map((p) => p.id)),
    [visibleProjects]
  );

  const scopedTasks = useMemo(
    () => tasks.filter((t) => visibleProjectIds.has(t.projectId)),
    [tasks, visibleProjectIds]
  );

  const scopedIncidents = useMemo(
    () => incidents.filter((inc) => visibleProjectIds.has(inc.projectId)),
    [incidents, visibleProjectIds]
  );

  const metrics = useMemo(
    () => computeBusinessMetrics(visibleProjects, clients, scopedTasks, scopedIncidents),
    [visibleProjects, clients, scopedTasks, scopedIncidents]
  );

  const portfolioStats = useMemo(() => {
    let upcomingCount = 0;
    let liveCount = 0;
    let preparingCount = 0;
    let vendorDelivered = 0;
    let vendorAlerts = 0;
    let totalVolunteers = 0;
    let availableVolunteers = 0;
    let busyVolunteers = 0;
    let totalBudgetCap = 0;

    for (const proj of visibleProjects) {
      const lifecycle = deriveEventLifecycleStatus(proj);
      if (lifecycle === 'Upcoming') upcomingCount++;
      if (lifecycle === 'Live') liveCount++;
      if (lifecycle === 'Preparing') preparingCount++;

      for (const v of proj.vendors || []) {
        if (v.deliveryStatus === 'delivered') vendorDelivered++;
        if (v.deliveryStatus === 'delayed' || v.deliveryStatus === 'issue') vendorAlerts++;
      }

      for (const vol of proj.volunteers || []) {
        totalVolunteers++;
        if (vol.availability === 'available') availableVolunteers++;
        if (vol.availability === 'busy') busyVolunteers++;
      }

      totalBudgetCap += computeBudgetSummary(proj).totalBudgetCap;
    }

    const clientEnquiries = clients.filter((c) =>
      (c.tags || []).some((t) => t === 'status:enquiry' || t === 'status:proposal')
    ).length;

    const pendingTasks = scopedTasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'failed'
    ).length;
    const awaitingApprovalTasks = scopedTasks.filter(
      (t) => t.status === 'awaiting_approval'
    ).length;

    return {
      upcomingCount,
      liveCount,
      preparingCount,
      clientEnquiries,
      pendingTasks,
      awaitingApprovalTasks,
      vendorDelivered,
      vendorAlerts,
      totalVolunteers,
      availableVolunteers,
      busyVolunteers,
      totalBudgetCap,
    };
  }, [visibleProjects, clients, scopedTasks]);

  const openAlerts = useMemo(() => {
    const openInc = getOpenIncidents(scopedIncidents);
    const vendorIssues = visibleProjects.flatMap((p) =>
      (p.vendors || [])
        .filter((v) => v.deliveryStatus === 'issue' || v.deliveryStatus === 'delayed')
        .map((v) => ({
          id: `${p.id}-${v.id}`,
          title: `${v.name} (${v.deliveryStatus})`,
          detail: `${p.title} · ${v.assignedLocation}`,
          severity: v.deliveryStatus === 'issue' ? 'high' : 'medium',
          targetTab: 'team-vendors' as EchoFrameTab,
        }))
    );
    return [
      ...openInc.map((inc) => ({
        id: inc.id,
        title: inc.title,
        detail: `${inc.location} · ${inc.severity.toUpperCase()}`,
        severity: inc.severity,
        targetTab: 'operations' as EchoFrameTab,
      })),
      ...vendorIssues,
    ].slice(0, 6);
  }, [scopedIncidents, visibleProjects]);

  return (
    <div className="space-y-6">
      {/* Agency Header & Quick Links */}
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="accent" size="sm">
                Business Agency Workspace
              </Badge>
              {auth?.user?.organizationName && (
                <Badge variant="neutral" size="sm">
                  {auth.user.organizationName}
                </Badge>
              )}
              <Badge variant={metrics.averageEventHealthScore >= 80 ? 'success' : 'warning'} size="sm">
                Avg Event Health: {metrics.averageEventHealthScore}/100
              </Badge>
            </div>
            <h2 className="text-lg font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Agency Portfolio &amp; Operations Dashboard
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Cross-event visibility across client pipelines, budgets, vendor readiness, team workload, and live event alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Users className="h-3.5 w-3.5" />}
              onClick={() => navigate('clients')}
            >
              Clients
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Palette className="h-3.5 w-3.5" />}
              onClick={() => navigate('decorations')}
            >
              Decorations
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Wallet className="h-3.5 w-3.5" />}
              onClick={() => navigate('budget')}
            >
              Budgets
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Activity className="h-3.5 w-3.5" />}
              onClick={() => navigate('operations')}
            >
              Operations Control Tower
            </Button>
          </div>
        </div>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Active Events"
          value={metrics.activeEvents}
          subtitle={`${portfolioStats.liveCount} live · ${portfolioStats.preparingCount} preparing`}
          status="success"
          icon={<Activity className="h-3.5 w-3.5" />}
          onClick={() => navigate('events')}
        />
        <KpiCard
          label="Upcoming Events"
          value={portfolioStats.upcomingCount}
          subtitle={`${metrics.totalEvents} total events`}
          status="info"
          icon={<CalendarClock className="h-3.5 w-3.5" />}
          onClick={() => navigate('events')}
        />
        <KpiCard
          label="Completed Events"
          value={metrics.completedEvents}
          subtitle="Archived & delivered"
          status="neutral"
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          onClick={() => navigate('events')}
        />
        <KpiCard
          label="Client Enquiries"
          value={portfolioStats.clientEnquiries}
          subtitle={`${metrics.totalClients} total clients`}
          status={portfolioStats.clientEnquiries > 0 ? 'warning' : 'info'}
          icon={<Briefcase className="h-3.5 w-3.5" />}
          onClick={() => navigate('clients')}
        />
        <KpiCard
          label="Pending Tasks"
          value={portfolioStats.pendingTasks}
          subtitle={`${portfolioStats.awaitingApprovalTasks} awaiting approval`}
          status={portfolioStats.awaitingApprovalTasks > 0 ? 'warning' : 'neutral'}
          icon={<ClipboardCheck className="h-3.5 w-3.5" />}
          onClick={() => navigate('operations')}
        />
        <KpiCard
          label="Vendor Readiness"
          value={`${portfolioStats.vendorDelivered}/${metrics.totalVendors}`}
          subtitle={
            portfolioStats.vendorAlerts > 0
              ? `${portfolioStats.vendorAlerts} delayed/issue`
              : 'All tracked vendors clear'
          }
          status={portfolioStats.vendorAlerts > 0 ? 'danger' : 'success'}
          icon={<Truck className="h-3.5 w-3.5" />}
          onClick={() => navigate('team-vendors')}
        />
      </div>

      {/* Budget Overview + Team Workload + Event-Day Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Budget Overview */}
        <Card padding="md">
          <CardHeader
            title="Portfolio Budget Overview"
            subtitle="Aggregated across all workspace events"
            icon={<Wallet className="h-4 w-4" />}
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('budget')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Budgets
              </Button>
            }
          />
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span style={{ color: 'var(--text-secondary)' }}>Estimated Total</span>
              <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(metrics.totalBudgetEstimated)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span style={{ color: 'var(--text-secondary)' }}>Vendor Quotations</span>
              <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(metrics.totalBudgetQuoted)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span style={{ color: 'var(--text-secondary)' }}>Actual Spent</span>
              <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatInr(metrics.totalActualSpent)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span style={{ color: 'var(--text-secondary)' }}>Outstanding Payables</span>
              <span
                className="font-mono font-semibold tabular-nums"
                style={{
                  color:
                    metrics.totalOutstandingPayments > 0
                      ? 'var(--status-warning)'
                      : 'var(--status-success)',
                }}
              >
                {formatInr(metrics.totalOutstandingPayments)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Team Workload */}
        <Card padding="md">
          <CardHeader
            title="Team &amp; Crew Workload"
            subtitle="Staff availability and execution throughput"
            icon={<Users className="h-4 w-4" />}
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('team-vendors')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Crew
              </Button>
            }
          />
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div
                className="rounded-[8px] p-2.5 text-center"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--status-success)' }}>
                  {portfolioStats.availableVolunteers}
                </div>
                <div style={{ color: 'var(--text-tertiary)' }}>Available</div>
              </div>
              <div
                className="rounded-[8px] p-2.5 text-center"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--status-warning)' }}>
                  {portfolioStats.busyVolunteers}
                </div>
                <div style={{ color: 'var(--text-tertiary)' }}>Assigned</div>
              </div>
              <div
                className="rounded-[8px] p-2.5 text-center"
                style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {portfolioStats.totalVolunteers}
                </div>
                <div style={{ color: 'var(--text-tertiary)' }}>Total Crew</div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span style={{ color: 'var(--text-secondary)' }}>Task Completion</span>
              <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                {metrics.completedTasks}/{metrics.totalTasks} completed
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Event-Day Alerts */}
        <Card padding="md">
          <CardHeader
            title="Event-Day Alerts"
            subtitle="Open incidents & vendor delivery flags"
            icon={<AlertOctagon className="h-4 w-4" />}
            action={
              <Badge variant={openAlerts.length > 0 ? 'danger' : 'success'} size="sm">
                {openAlerts.length} active
              </Badge>
            }
          />
          <CardContent>
            {openAlerts.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-4 w-4" style={{ color: 'var(--status-success)' }} />}
                title="All events running smoothly"
                description="No open incidents or vendor delivery alerts."
              />
            ) : (
              <div className="space-y-2">
                {openAlerts.map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => navigate(alert.targetTab)}
                    className="w-full text-left rounded-[8px] p-2.5 flex items-center justify-between gap-2 transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {alert.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                        {alert.detail}
                      </div>
                    </div>
                    <Badge
                      variant={alert.severity === 'critical' || alert.severity === 'high' ? 'danger' : 'warning'}
                      size="sm"
                    >
                      {alert.severity}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Portfolio Events Quick Snapshot */}
      <Card padding="md">
        <CardHeader
          title="Managed Events Portfolio"
          subtitle="Click any event to switch active focus across Operations, Decorations, and Budgets."
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate('events')}>
              Manage All Events
            </Button>
          }
        />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleProjects.map((proj) => {
              const lifecycle = deriveEventLifecycleStatus(proj);
              const health = computeEventHealth(proj, scopedTasks, scopedIncidents, conflicts);
              const bud = computeBudgetSummary(proj);
              const client = clients.find((c) => c.id === proj.clientId);

              return (
                <div
                  key={proj.id}
                  className="rounded-[10px] p-3.5 space-y-2.5"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {proj.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                        {proj.date} · {proj.locationOrPlatform}
                      </div>
                    </div>
                    <Badge variant={getLifecycleVariant(lifecycle)} size="sm" dot>
                      {lifecycle}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Client: <strong>{client?.name || 'Internal'}</strong>
                    </span>
                    <Badge variant={health.tone} size="sm">
                      Health {health.score}/100
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--border-subtle)]">
                    <span style={{ color: 'var(--text-tertiary)' }}>
                      Quotes: {formatInr(bud.quotedTotal)} · Spent: {formatInr(bud.actualExpenditure)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedProjectId(proj.id);
                        navigate('events');
                      }}
                    >
                      Open
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
