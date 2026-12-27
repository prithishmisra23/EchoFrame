'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEchoFrame } from '@/lib/store';
import { useAuth } from '@/lib/auth';
import type { Project } from '@/lib/types';
import { Button, Card, CardContent, CardHeader, LoadingState } from '@/components/ui';
import { ArrowRight, KeyRound, Radio } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { OverviewScreen } from '@/components/dashboard/OverviewScreen';
import { EventsScreen } from '@/components/projects/EventsScreen';
import { ScheduleHallsScreen } from '@/components/projects/ScheduleHallsScreen';
import { LiveOperations } from '@/components/operations/LiveOperations';
import { TeamVendorsScreen } from '@/components/operations/TeamVendorsScreen';
import { AttendeePersonalAiExperience } from '@/components/attendees/AttendeePersonalAiExperience';
import { AudienceQaScreen } from '@/components/attendees/AudienceQaScreen';
import { StageHostExperience } from '@/components/stage-host/StageHostExperience';
import { VoiceCommandCenter } from '@/components/voice-command/VoiceCommandCenter';
import { IntegrationsScreen } from '@/components/settings/IntegrationsScreen';
import { SettingsScreen } from '@/components/settings/SettingsScreen';
import { AgentStudio } from '@/components/agents/AgentStudio';
import { EventOperator } from '@/components/operator/EventOperator';
import { PersonalEventStudio } from '@/components/personal/PersonalEventStudio';
import { ClientManager } from '@/components/clients/ClientManager';
import { DecorationPlanner } from '@/components/decorations/DecorationPlanner';
import { BudgetManager } from '@/components/budget/BudgetManager';
import { ProjectDetailModal } from '@/components/projects/ProjectDetailModal';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { EventOnboardingWizard } from '@/components/onboarding/EventOnboardingWizard';
import { QrShareDialog } from '@/components/projects/QrShareDialog';
import { VoiceCampaignModal } from '@/components/projects/VoiceCampaignModal';
import { VoicePreviewModal } from '@/components/agents/VoicePreviewModal';
import { ApprovalModal } from '@/components/operations/ApprovalModal';
import { ExecutionDetailModal } from '@/components/operations/ExecutionDetailModal';

export default function Home() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated } = useAuth();
  const {
    activeTab,
    setActiveTab,
    agents,
    getVisibleProjectsForUser,
    activeApprovalTask,
    setActiveApprovalTask,
    activeExecutionResult,
    setActiveExecutionResult,
  } = useEchoFrame();

  useEffect(() => {
    if (
      user?.accountType === 'personal' &&
      (activeTab === 'clients' ||
        activeTab === 'decorations' ||
        activeTab === 'budget' ||
        activeTab === 'operations')
    ) {
      setActiveTab('overview');
    }
  }, [user?.accountType, activeTab, setActiveTab]);

  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(user?.id),
    [getVisibleProjectsForUser, user?.id]
  );

  const [sidebarManualOverride, setSidebarManualOverride] = useState<boolean | null>(null);
  const [isTabletViewport, setIsTabletViewport] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const update = () => setIsTabletViewport(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const sidebarCollapsed =
    sidebarManualOverride !== null ? sidebarManualOverride : isTabletViewport;

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeProjectDetailId, setActiveProjectDetailId] = useState<string | null>(null);
  const [activeBriefingProjectId, setActiveBriefingProjectId] = useState<string | null>(null);
  const [showCreateProjectModal, setShowCreateProjectModal] = useState(false);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [qrShareProject, setQrShareProject] = useState<Project | null>(null);
  const [previewAgentId, setPreviewAgentId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <div className="w-full max-w-md">
          <LoadingState label="Verifying EchoFrame workspace session..." rows={3} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <Card padding="lg" className="w-full max-w-md">
          <CardHeader
            title="Organizer Sign In Required"
            subtitle="Redirecting to EchoFrame authentication..."
            icon={<KeyRound className="h-4 w-4" />}
          />
          <CardContent className="space-y-4">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Sign in with your organizer account or enter the Demo Workspace to access private
              event operations, incidents, and AI Stage Host controls.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/login">
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Go to Sign In
                </Button>
              </Link>
              <Link href="/signup">
                <Button variant="secondary" size="md">
                  Create Account
                </Button>
              </Link>
            </div>
            <div
              className="pt-2 text-[11px] flex items-center gap-1.5"
              style={{ color: 'var(--text-tertiary)', borderTop: '1px solid var(--border-subtle)' }}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public attendee portals remain accessible without sign-in at /event/[id].</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeProjectDetail = activeProjectDetailId
    ? visibleProjects.find((p) => p.id === activeProjectDetailId) || null
    : null;
  const activeBriefingProject = activeBriefingProjectId
    ? visibleProjects.find((p) => p.id === activeBriefingProjectId) || null
    : null;
  const previewingAgent = previewAgentId ? agents.find((a) => a.id === previewAgentId) || null : null;

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'overview':
      case 'dashboard':
        return <OverviewScreen onOpenQrShare={(project) => setQrShareProject(project)} />;
      case 'events':
      case 'projects':
        return (
          <EventsScreen
            onSelectProject={(project) => setActiveProjectDetailId(project.id)}
            onOpenCreateModal={() => setShowCreateProjectModal(true)}
            onOpenOnboarding={() => setShowOnboardingWizard(true)}
            onOpenQrShare={(project) => setQrShareProject(project)}
            onOpenVoiceCampaign={(project) => setActiveBriefingProjectId(project.id)}
          />
        );
      case 'operations':
        return <LiveOperations />;
      case 'schedule':
        return <ScheduleHallsScreen />;
      case 'attendees':
        return <AttendeePersonalAiExperience />;
      case 'team-vendors':
        return <TeamVendorsScreen />;
      case 'stage-host':
        return <StageHostExperience />;
      case 'voice-inbox':
      case 'command':
        return <VoiceCommandCenter />;
      case 'audience-qa':
        return <AudienceQaScreen />;
      case 'integrations':
        return <IntegrationsScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'agents':
        return <AgentStudio />;
      case 'personal-studio':
        return <PersonalEventStudio />;
      case 'clients':
        return <ClientManager />;
      case 'decorations':
        return <DecorationPlanner />;
      case 'budget':
        return <BudgetManager />;
      case 'operator':
        return <EventOperator />;
      default:
        return <OverviewScreen onOpenQrShare={(project) => setQrShareProject(project)} />;
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      <Header
        onOpenMobileNav={() => setMobileNavOpen(true)}
        onOpenCreateProject={() => setShowCreateProjectModal(true)}
        onOpenQrShare={(project) => setQrShareProject(project)}
      />

      <div className="flex-1 flex min-w-0">
        <Sidebar
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() =>
            setSidebarManualOverride((prev) => !(prev !== null ? prev : isTabletViewport))
          }
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onOpenQrShare={(project) => setQrShareProject(project)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-[1440px] mx-auto w-full">{renderActiveScreen()}</div>
        </main>
      </div>

      {/* Global Modals */}
      {activeProjectDetail && (
        <ProjectDetailModal
          project={activeProjectDetail}
          onClose={() => setActiveProjectDetailId(null)}
          onOpenVoiceCampaign={(p) => setActiveBriefingProjectId(p.id)}
          onTestVoiceAgent={(agentId) => setPreviewAgentId(agentId)}
        />
      )}

      {activeBriefingProject && (
        <VoiceCampaignModal
          project={activeBriefingProject}
          onClose={() => setActiveBriefingProjectId(null)}
        />
      )}

      {showCreateProjectModal && (
        <CreateProjectModal onClose={() => setShowCreateProjectModal(false)} />
      )}

      {showOnboardingWizard && (
        <EventOnboardingWizard
          open={showOnboardingWizard}
          onClose={() => setShowOnboardingWizard(false)}
          onCompleted={(created) => setQrShareProject(created)}
        />
      )}

      {qrShareProject && (
        <QrShareDialog
          project={qrShareProject}
          onClose={() => setQrShareProject(null)}
        />
      )}

      {previewingAgent && (
        <VoicePreviewModal
          agent={previewingAgent}
          onClose={() => setPreviewAgentId(null)}
        />
      )}

      {/* Global Task Approval & Execution Modals (LiveOperations mounts its own when activeTab === 'operations') */}
      {activeTab !== 'operations' && activeApprovalTask && (
        <ApprovalModal
          task={activeApprovalTask}
          onClose={() => setActiveApprovalTask(null)}
        />
      )}

      {activeTab !== 'operations' && activeExecutionResult && (
        <ExecutionDetailModal
          execution={activeExecutionResult}
          onClose={() => setActiveExecutionResult(null)}
        />
      )}
    </div>
  );
}
