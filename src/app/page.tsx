'use client';

import React, { useEffect, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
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
import { ProjectDetailModal } from '@/components/projects/ProjectDetailModal';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { VoiceCampaignModal } from '@/components/projects/VoiceCampaignModal';
import { VoicePreviewModal } from '@/components/agents/VoicePreviewModal';
import { ApprovalModal } from '@/components/operations/ApprovalModal';
import { ExecutionDetailModal } from '@/components/operations/ExecutionDetailModal';

export default function Home() {
  const {
    activeTab,
    agents,
    projects,
    activeApprovalTask,
    setActiveApprovalTask,
    activeExecutionResult,
    setActiveExecutionResult,
  } = useEchoFrame();

  const [sidebarManualOverride, setSidebarManualOverride] = useState<boolean | null>(null);
  const [isTabletViewport, setIsTabletViewport] = useState(false);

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
  const [previewAgentId, setPreviewAgentId] = useState<string | null>(null);

  const activeProjectDetail = activeProjectDetailId
    ? projects.find((p) => p.id === activeProjectDetailId) || null
    : null;
  const activeBriefingProject = activeBriefingProjectId
    ? projects.find((p) => p.id === activeBriefingProjectId) || null
    : null;
  const previewingAgent = previewAgentId ? agents.find((a) => a.id === previewAgentId) || null : null;

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'overview':
      case 'dashboard':
        return <OverviewScreen />;
      case 'events':
      case 'projects':
        return (
          <EventsScreen
            onSelectProject={(project) => setActiveProjectDetailId(project.id)}
            onOpenCreateModal={() => setShowCreateProjectModal(true)}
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
      case 'operator':
        return <EventOperator />;
      default:
        return <OverviewScreen />;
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
      />

      <div className="flex-1 flex min-w-0">
        <Sidebar
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() =>
            setSidebarManualOverride((prev) => !(prev !== null ? prev : isTabletViewport))
          }
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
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
