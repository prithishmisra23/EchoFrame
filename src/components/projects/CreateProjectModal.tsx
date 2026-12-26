'use client';

import React, { useState } from 'react';
import { ProjectType } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import {
  Button,
  Dialog,
  Input,
  Textarea,
  useToast,
} from '@/components/ui';
import { Calendar, Headphones, Plus } from 'lucide-react';

interface CreateProjectModalProps {
  onClose: () => void;
}

export function CreateProjectModal({ onClose }: CreateProjectModalProps) {
  const { createProject, agents, setSelectedProjectId } = useEchoFrame();
  const { toast } = useToast();

  const [type, setType] = useState<ProjectType>('event');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('Nov 20 - 22, 2026');
  const [locationOrPlatform, setLocationOrPlatform] = useState('Bharat Mandapam, New Delhi');
  const [tagInput, setTagInput] = useState('Sarvam AI, Event OS, Multilingual');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const assignedAgentIds = agents
      .filter((a) => a.domain === type || a.domain === 'shared')
      .map((a) => a.id);

    const tags = tagInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const defaultHallId = `hall-${Date.now().toString(36)}`;

    const created = createProject({
      type,
      title: title.trim(),
      description: description.trim(),
      date,
      locationOrPlatform,
      assignedAgentIds,
      tags: tags.length > 0 ? tags : [type.toUpperCase()],
      halls:
        type === 'event'
          ? [
              {
                id: defaultHallId,
                name: 'Main Auditorium',
                capacity: 1000,
                zone: 'Central Wing',
                avEquipment: ['4K LED Wall', 'Wireless Lavalier Mics', 'PA System'],
                status: 'operational',
              },
            ]
          : undefined,
      speakers:
        type === 'event'
          ? [
              {
                id: `spk-${Date.now()}-1`,
                name: 'Dr. Meera Krishnan',
                title: 'Director of Indic AI Architecture',
                company: 'Bharat Speech Labs',
                email: 'meera@bharatspeech.org',
                phone: '+91 98100 11223',
                sessionTitle: 'Real-time Multilingual Voice Orchestration at Scale',
                timeSlot: 'Day 1 · 10:00 AM',
                stage: 'Main Auditorium',
                status: 'pending',
              },
            ]
          : undefined,
      guests:
        type === 'podcast'
          ? [
              {
                id: `gst-${Date.now()}-1`,
                name: 'Alex Rivera',
                role: 'Lead Voice Researcher at SynthAudio',
                topic: 'Low-latency Multilingual Voice Stacks with Sarvam AI',
                episodeNumber: 1,
                email: 'alex@synthaudio.ai',
                phone: '+91 98100 44556',
                status: 'booked',
                recordingDate: 'Next Tuesday at 10:00 AM IST',
              },
            ]
          : undefined,
      agenda:
        type === 'event'
          ? [
              {
                id: `ag-${Date.now()}-1`,
                time: '09:00 AM',
                endTime: '09:30 AM',
                title: 'Opening Remarks & Host Kickoff',
                speaker: 'Nova Thorne (AI Stage Host)',
                stage: 'Main Auditorium',
                hallId: defaultHallId,
                status: 'upcoming',
                durationMinutes: 30,
              },
            ]
          : undefined,
    });

    setSelectedProjectId(created.id);
    toast({
      title: 'Workspace initialized',
      description: `${created.title} has been added to your Events portfolio.`,
      variant: 'success',
    });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Create Production Workspace"
      description="Provision an operational workspace with halls, run-of-show agenda, and assigned AI specialists."
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-project-form"
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Initialize Workspace
          </Button>
        </>
      }
    >
      <form id="create-project-form" onSubmit={handleCreate} className="space-y-4">
        {/* Domain Type Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setType('event');
              setLocationOrPlatform('Bharat Mandapam, New Delhi');
            }}
            className="rounded-[10px] p-3 text-left transition-default flex items-center gap-2.5 cursor-pointer"
            style={{
              background: type === 'event' ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
              border: `1px solid ${
                type === 'event' ? 'var(--accent-border)' : 'var(--border-default)'
              }`,
            }}
          >
            <Calendar
              className="h-4 w-4 flex-shrink-0"
              style={{ color: type === 'event' ? 'var(--accent)' : 'var(--text-secondary)' }}
              aria-hidden="true"
            />
            <div>
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Conference / Event
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                6 Event Specialists
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setType('podcast');
              setLocationOrPlatform('Spotify, YouTube, Apple Podcasts');
            }}
            className="rounded-[10px] p-3 text-left transition-default flex items-center gap-2.5 cursor-pointer"
            style={{
              background: type === 'podcast' ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
              border: `1px solid ${
                type === 'podcast' ? 'var(--accent-border)' : 'var(--border-default)'
              }`,
            }}
          >
            <Headphones
              className="h-4 w-4 flex-shrink-0"
              style={{ color: type === 'podcast' ? 'var(--accent)' : 'var(--text-secondary)' }}
              aria-hidden="true"
            />
            <div>
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Podcast Show
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                5 Production Specialists
              </div>
            </div>
          </button>
        </div>

        <Input
          label="Title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            type === 'event' ? 'e.g. Quantum AI World Summit 2026' : 'e.g. The Synthetic Frontier'
          }
        />

        <Textarea
          label="Description & Objectives"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Key mission, audience profile, and operational goals..."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Schedule"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Input
            label={type === 'event' ? 'Venue / Location' : 'Distribution Channels'}
            value={locationOrPlatform}
            onChange={(e) => setLocationOrPlatform(e.target.value)}
          />
        </div>

        <Input
          label="Tags (comma-separated)"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          placeholder="Sarvam AI, Multilingual, Operations..."
        />
      </form>
    </Dialog>
  );
}
