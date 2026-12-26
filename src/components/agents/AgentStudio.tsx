'use client';

import React, { useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { Agent } from '@/lib/types';
import { Badge, Button, EmptyState, SearchFilterBar, Tabs } from '@/components/ui';
import { AgentCard } from './AgentCard';
import { AgentEditorModal } from './AgentEditorModal';
import { VoicePreviewModal } from './VoicePreviewModal';
import { Bot, Calendar, Headphones, Plus } from 'lucide-react';

export function AgentStudio() {
  const { agents, createAgent } = useEchoFrame();

  const [filterDomain, setFilterDomain] = useState<'all' | 'event' | 'podcast'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [previewingVoiceAgent, setPreviewingVoiceAgent] = useState<Agent | null>(null);

  const filteredAgents = agents.filter((agent) => {
    if (filterDomain !== 'all' && agent.domain !== filterDomain) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        agent.name.toLowerCase().includes(q) ||
        agent.title.toLowerCase().includes(q) ||
        agent.systemPrompt.toLowerCase().includes(q) ||
        agent.role.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const eventCount = agents.filter((a) => a.domain === 'event').length;
  const podcastCount = agents.filter((a) => a.domain === 'podcast').length;

  const handleCreateAgent = () => {
    const created = createAgent({
      name: 'Custom Voice Agent',
      title: 'Specialized Operations Associate',
      domain: filterDomain === 'podcast' ? 'podcast' : 'event',
      role: 'custom',
      avatar: '🤖',
      autonomyLevel: 'require_approval',
      systemPrompt:
        'You are a specialized EchoFrame agent powered by Sarvam AI across live events and productions.',
    });
    setEditingAgent(created);
  };

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              className="text-base font-semibold flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <Bot className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>AI Agent Profiles</span>
            </h2>
            <Badge variant="accent" size="sm">
              {agents.length} Configured
            </Badge>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Configure system prompts, Sarvam AI / Web Speech voice personas, knowledge sources, and approval policies for each AI worker.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={handleCreateAgent}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          className="self-start sm:self-auto"
        >
          Provision Agent
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search agents by name, role, or prompt..."
        ariaLabel="Search AI agents"
        resultCount={filteredAgents.length}
        filters={
          <Tabs
            variant="segmented"
            size="sm"
            value={filterDomain}
            onChange={(id) => setFilterDomain(id as typeof filterDomain)}
            ariaLabel="Filter agents by domain"
            items={[
              { id: 'all', label: 'All', badge: agents.length },
              {
                id: 'event',
                label: 'Events',
                badge: eventCount,
                icon: <Calendar className="h-3.5 w-3.5" />,
              },
              {
                id: 'podcast',
                label: 'Podcasts',
                badge: podcastCount,
                icon: <Headphones className="h-3.5 w-3.5" />,
              },
            ]}
          />
        }
      />

      {/* Agents Grid */}
      {filteredAgents.length === 0 ? (
        <EmptyState
          icon={<Bot className="h-5 w-5" />}
          title="No matching agent profiles"
          description="Adjust your domain filter or search query, or provision a new agent."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFilterDomain('all');
                setSearchQuery('');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onEdit={(a) => setEditingAgent(a)}
              onTestVoice={(a) => setPreviewingVoiceAgent(a)}
            />
          ))}
        </div>
      )}

      {/* Agent Editor Modal */}
      {editingAgent && (
        <AgentEditorModal agent={editingAgent} onClose={() => setEditingAgent(null)} />
      )}

      {/* Voice Preview Modal */}
      {previewingVoiceAgent && (
        <VoicePreviewModal
          agent={previewingVoiceAgent}
          onClose={() => setPreviewingVoiceAgent(null)}
        />
      )}
    </div>
  );
}
