'use client';

import React, { useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import type {
  AgendaItem,
  EventFaq,
  IndicLanguageCode,
  PersonalEventCategory,
  PersonalEventPlan,
} from '@/lib/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Calendar,
  CheckSquare,
  Clock,
  Gamepad2,
  Heart,
  ListChecks,
  Megaphone,
  Mic,
  PartyPopper,
  Plus,
  Rocket,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';

const CATEGORY_OPTIONS: Array<{ value: PersonalEventCategory; label: string }> = [
  { value: 'birthday', label: 'Birthday Celebration' },
  { value: 'anniversary', label: 'Anniversary Dinner / Party' },
  { value: 'wedding', label: 'Small Wedding / Reception' },
  { value: 'engagement', label: 'Engagement / Roka Ceremony' },
  { value: 'housewarming', label: 'Housewarming / Griha Pravesh' },
  { value: 'house_party', label: 'House Party / Get-Together' },
  { value: 'family_gathering', label: 'Family Gathering / Reunion' },
  { value: 'religious_gathering', label: 'Religious / Puja Gathering' },
  { value: 'college_event', label: 'College Event / Farewell' },
  { value: 'corporate_event', label: 'Team / Corporate Social' },
  { value: 'custom', label: 'Custom Personal Event' },
];

const QUICK_CHIPS: Array<{
  label: string;
  category: PersonalEventCategory;
  prompt: string;
}> = [
  {
    label: '60th Indian Birthday at home',
    category: 'birthday',
    prompt:
      "Planning Dad's 60th Indian Birthday celebration at home next Saturday evening from 6:30 PM to 10:30 PM for around 45 family members and close friends. Warm marigold decor, retro Hindi music, cake cutting at 8 PM, dinner buffet, and family trivia games.",
  },
  {
    label: 'Anniversary dinner',
    category: 'anniversary',
    prompt:
      'Planning a 25th Wedding Anniversary intimate dinner at our garden terrace for 30 guests at 7:30 PM. Candlelight & white floral theme, toast speech, live acoustic playlist, and photo memories slideshow.',
  },
  {
    label: 'House Party',
    category: 'house_party',
    prompt:
      'Hosting a relaxed Saturday night House Party in our apartment living room starting at 8:00 PM for 20 friends. Finger food, mocktails, board games, Bollywood & indie playlist, and icebreaker rounds.',
  },
  {
    label: 'Small Wedding',
    category: 'wedding',
    prompt:
      'Organizing an intimate daytime Small Wedding & Reception for 80 guests from 10:00 AM to 4:00 PM at a courtyard venue. Traditional floral mandap, welcome drinks, ceremony cues, family lunch, and gentle background shehnai.',
  },
];

const LANGUAGE_OPTIONS: Array<{ value: IndicLanguageCode; label: string }> = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { value: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { value: 'te-IN', label: 'తెలుగు (Telugu)' },
  { value: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { value: 'bn-IN', label: 'বাংলা (Bengali)' },
  { value: 'mr-IN', label: 'मराठी (Marathi)' },
];

function createEmptyPlan(): PersonalEventPlan {
  return {
    category: 'birthday',
    title: '',
    date: '',
    time: '',
    venue: '',
    expectedGuests: 35,
    theme: '',
    estimatedBudget: undefined,
    activities: [],
    foodCatering: [],
    decorationPreferences: [],
    soundMusicNeeds: [],
    specialInstructions: '',
    timelineSuggestions: [],
    hostingScript: '',
    welcomeMessage: '',
    guestEngagementActivities: [],
    gamesAndEntertainment: [],
    announcementSchedule: [],
    preparationChecklist: [],
    shoppingAndVendorNeeds: [],
    eventDayChecklist: [],
    postEventFollowUps: [],
    isSuggestedOnly: true,
  };
}

function parseLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function joinLines(items?: string[]): string {
  return (items || []).join('\n');
}

function SuggestionBadge() {
  return (
    <Badge variant="warning" size="sm">
      AI Suggestion — Unconfirmed
    </Badge>
  );
}

export function PersonalEventStudio() {
  const {
    sarvamSettings,
    createProject,
    createAnnouncement,
    setSelectedProjectId,
    setActiveTab,
  } = useEchoFrame();
  const { toast } = useToast();

  const [description, setDescription] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<PersonalEventCategory>('birthday');
  const [language, setLanguage] = useState<IndicLanguageCode>('en-IN');
  const [isGenerating, setIsGenerating] = useState(false);
  const [providerMeta, setProviderMeta] = useState<string | null>(null);
  const [hasGeneratedPlan, setHasGeneratedPlan] = useState(false);
  const [plan, setPlan] = useState<PersonalEventPlan>(createEmptyPlan);
  const [isSaving, setIsSaving] = useState(false);

  const handleGeneratePlan = async (overrideDesc?: string, overrideCat?: PersonalEventCategory) => {
    const promptText = (overrideDesc ?? description).trim();
    const categoryToUse = overrideCat ?? selectedCategory;

    if (promptText.length < 5) {
      toast({
        title: 'Describe your event first',
        description: 'Enter at least a short sentence or pick a quick chip above.',
        variant: 'warning',
      });
      return;
    }

    setIsGenerating(true);
    setProviderMeta(null);

    try {
      const res = await fetch('/api/intelligence/plan-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: promptText,
          category: categoryToUse,
          language,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.plan) {
        throw new Error(data.error || 'Unable to generate personal event plan.');
      }

      const generated = data.plan as PersonalEventPlan;
      setPlan({
        ...createEmptyPlan(),
        ...generated,
        sourceDescription: promptText,
        category: generated.category || categoryToUse,
        isSuggestedOnly: true,
      });
      setSelectedCategory(generated.category || categoryToUse);
      setHasGeneratedPlan(true);
      setProviderMeta(
        data.provider === 'sarvam_ai'
          ? 'Generated with Sarvam AI · Review & edit freely'
          : 'Generated with EchoFrame Smart Planner · Review & edit freely'
      );
      toast({
        title: '10-part event plan ready',
        description: 'All items are editable AI suggestions — nothing is booked or confirmed yet.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Planner error',
        description: err instanceof Error ? err.message : 'Unable to plan event.',
        variant: 'danger',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleChipClick = (chip: (typeof QUICK_CHIPS)[number]) => {
    setDescription(chip.prompt);
    setSelectedCategory(chip.category);
    void handleGeneratePlan(chip.prompt, chip.category);
  };

  const updatePlanField = <K extends keyof PersonalEventPlan>(
    key: K,
    value: PersonalEventPlan[K]
  ) => {
    setPlan((prev) => ({
      ...prev,
      [key]: value,
      isSuggestedOnly: true,
    }));
  };

  const handleSaveAndLaunch = (targetTab: 'stage-host' | 'overview') => {
    const cleanTitle = plan.title?.trim();
    if (!cleanTitle) {
      toast({
        title: 'Event name required',
        description: 'Give your event a title before saving.',
        variant: 'warning',
      });
      return;
    }

    setIsSaving(true);
    try {
      const eventId = `proj-personal-${Date.now().toString(36)}`;
      const agenda: AgendaItem[] = (plan.timelineSuggestions || []).map((item, idx) => ({
        id: `${eventId}-ag-${idx + 1}`,
        time: item.time || 'TBD',
        title: item.title || `Moment ${idx + 1}`,
        description: item.notes,
        speaker: 'Host / AI Emcee',
        stage: plan.venue?.trim() || 'Main Gathering Area',
        status: idx === 0 ? 'live' : 'upcoming',
        durationMinutes: item.durationMinutes || 30,
        track: plan.category,
      }));

      const faqs: EventFaq[] = [
        plan.venue
          ? {
              category: 'venue',
              question: 'Where is the celebration taking place?',
              answer: `${plan.venue}${plan.time ? ` starting around ${plan.time}` : ''}.`,
            }
          : null,
        plan.foodCatering && plan.foodCatering.length > 0
          ? {
              category: 'food',
              question: 'What food and refreshments are planned?',
              answer: `Planned menu notes: ${plan.foodCatering.join(', ')}.`,
            }
          : null,
        plan.specialInstructions
          ? {
              category: 'rules',
              question: 'Are there any special instructions for guests?',
              answer: plan.specialInstructions,
            }
          : null,
      ].filter((f): f is EventFaq => Boolean(f));

      const created = createProject({
        id: eventId,
        type: 'event',
        accountScope: 'personal',
        eventCategory: plan.category,
        title: cleanTitle,
        description:
          plan.sourceDescription ||
          plan.welcomeMessage ||
          `${cleanTitle} (${plan.category.replace('_', ' ')})`,
        date: plan.date?.trim() || 'Upcoming Date',
        locationOrPlatform: plan.venue?.trim() || 'Home / Private Venue',
        status: 'active',
        lifecycleStatus: 'Preparing',
        agenda,
        faqs,
        venueDetails: {
          venueName: plan.venue?.trim() || 'Home / Private Venue',
          address: plan.venue?.trim() || 'Shared with invited guests',
          wifiSsid: '',
          eventTimings: plan.time?.trim() || undefined,
          rules: plan.specialInstructions ? [plan.specialInstructions] : undefined,
        },
        personalPlan: {
          ...plan,
          isSuggestedOnly: true,
          generatedAt: plan.generatedAt || new Date().toISOString(),
        },
        introvertMode: {
          enabled: true,
          speakingFrequency: 'balanced',
          quietMode: false,
          autoRespondToGuests: true,
          preferWrittenConfirmations: true,
        },
        hostPersonality: 'friendly_casual',
        hostCustomInstructions: plan.specialInstructions || undefined,
        publicConfig: {
          publicEnabled: true,
          showSchedule: true,
          showSpeakers: false,
          showVenue: true,
          showWifi: false,
          showAnnouncements: true,
          showQa: true,
          showAssistant: true,
          showDecorationsPreview: false,
          showSponsors: false,
          showPolicies: true,
          customWelcomeBanner: plan.welcomeMessage?.trim() || undefined,
        },
        metrics: {
          progressPercent: 25,
          tasksTotal:
            (plan.preparationChecklist?.length || 0) + (plan.eventDayChecklist?.length || 0),
          tasksCompleted: 0,
          speakersOrGuestsCount: 0,
          registeredAttendeesCount: plan.expectedGuests || 25,
          callsMadeCount: 0,
        },
        tags: ['Personal', plan.category.replace('_', ' '), plan.theme || 'Celebration'].filter(
          Boolean
        ),
      });

      // Seed initial draft announcements from the AI announcement schedule
      for (const cue of plan.announcementSchedule || []) {
        if (!cue.script?.trim()) continue;
        createAnnouncement({
          projectId: created.id,
          hallName: plan.venue?.trim() || 'Main Gathering Area',
          sessionTitle: cue.cue,
          type: 'custom',
          language,
          voiceId: 'shubh_en_narration',
          script: cue.script.trim(),
          status: 'draft',
        });
      }

      setSelectedProjectId(created.id);
      toast({
        title: 'Event saved & launched!',
        description:
          targetTab === 'stage-host'
            ? 'Opening AI Host & Introvert Mode for your event.'
            : 'Opening your Personal Event Overview.',
        variant: 'success',
      });
      setActiveTab(targetTab);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-heading flex items-center gap-2">
              <PartyPopper className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Personal Event Creation Studio</span>
            </h1>
            <Badge variant="accent" size="sm">
              10-Part AI Planner
            </Badge>
            <SuggestionBadge />
          </div>
          <p className="text-body mt-1">
            Describe your birthday, anniversary, wedding, or house party in plain words. EchoFrame
            organizes a complete, editable plan — never inventing confirmed bookings or costs.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPlan(createEmptyPlan());
              setHasGeneratedPlan(true);
            }}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Start Blank Plan
          </Button>
          {hasGeneratedPlan && (
            <Button
              variant="primary"
              size="md"
              loading={isSaving}
              onClick={() => handleSaveAndLaunch('stage-host')}
              leftIcon={<Rocket className="h-4 w-4" />}
            >
              Save &amp; Launch My Event
            </Button>
          )}
        </div>
      </div>

      {/* Step 1: Natural Language Description & Quick Chips */}
      <Card padding="lg">
        <CardHeader
          title="Tell us about your celebration"
          subtitle="Pick a quick starter or describe your event naturally — date, venue, guests, food, music, and vibe."
          icon={<Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
          action={
            providerMeta ? (
              <Badge variant="info" size="sm">
                {providerMeta}
              </Badge>
            ) : undefined
          }
        />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleChipClick(chip)}
                className="rounded-full px-3 py-1.5 text-xs font-medium transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                style={{
                  background: 'var(--accent-subtle)',
                  color: 'var(--accent)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                ✨ {chip.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6">
              <Select
                label="Event Category (11 Supported)"
                value={selectedCategory}
                onChange={(e) => {
                  const cat = e.target.value as PersonalEventCategory;
                  setSelectedCategory(cat);
                  updatePlanField('category', cat);
                }}
                options={CATEGORY_OPTIONS}
              />
            </div>
            <div className="md:col-span-6">
              <Select
                label="Preferred Language for Scripts & Cues"
                value={language}
                onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
                options={LANGUAGE_OPTIONS}
              />
            </div>
          </div>

          <Textarea
            label="Describe your event in natural language"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g., Hosting my mom's 60th birthday at home this Sunday at 7 PM for 40 relatives. Want soft fairy lights, chaat counter, cake cutting at 8:30 PM, and gentle Bollywood classics..."
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Calls <code className="font-mono">POST /api/intelligence/plan-event</code>. All
              generated details stay editable drafts until you save.
            </span>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={isGenerating}
              onClick={() => void handleGeneratePlan()}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              {isGenerating ? 'Planning Your Event…' : 'Generate 10-Part Event Plan'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Editable Extracted Details & 10-Part Plan */}
      {hasGeneratedPlan && (
        <div className="space-y-6">
          {/* Core Extracted Event Fields */}
          <Card padding="lg">
            <CardHeader
              title="Extracted Event Details (Editable)"
              subtitle="Verify or adjust your event basics, guests, theme, food, music, and special instructions."
              icon={<Calendar className="h-4 w-4" />}
              action={<SuggestionBadge />}
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <Input
                  label="Event Name"
                  required
                  value={plan.title || ''}
                  onChange={(e) => updatePlanField('title', e.target.value)}
                  placeholder="e.g., Dad's 60th Birthday Celebration"
                />
                <Select
                  label="Category"
                  value={plan.category}
                  onChange={(e) =>
                    updatePlanField('category', e.target.value as PersonalEventCategory)
                  }
                  options={CATEGORY_OPTIONS}
                />
                <Input
                  label="Venue / Location"
                  value={plan.venue || ''}
                  onChange={(e) => updatePlanField('venue', e.target.value)}
                  placeholder="e.g., Our Home Terrace, Indiranagar"
                />
                <Input
                  label="Date"
                  value={plan.date || ''}
                  onChange={(e) => updatePlanField('date', e.target.value)}
                  placeholder="e.g., Saturday, May 16"
                />
                <Input
                  label="Start / Event Time"
                  value={plan.time || ''}
                  onChange={(e) => updatePlanField('time', e.target.value)}
                  placeholder="e.g., 6:30 PM – 10:30 PM"
                />
                <Input
                  label="Expected Guests"
                  type="number"
                  min={1}
                  value={plan.expectedGuests ?? ''}
                  onChange={(e) =>
                    updatePlanField(
                      'expectedGuests',
                      e.target.value ? Number(e.target.value) : undefined
                    )
                  }
                  placeholder="40"
                />
                <Input
                  label="Theme / Vibe"
                  value={plan.theme || ''}
                  onChange={(e) => updatePlanField('theme', e.target.value)}
                  placeholder="e.g., Warm Marigold & Retro Gold"
                />
                <Input
                  label="Estimated Budget (Unconfirmed Estimate)"
                  type="number"
                  min={0}
                  value={plan.estimatedBudget ?? ''}
                  onChange={(e) =>
                    updatePlanField(
                      'estimatedBudget',
                      e.target.value ? Number(e.target.value) : undefined
                    )
                  }
                  placeholder="Optional personal estimate (INR)"
                />
                <Input
                  label="Special Instructions"
                  value={plan.specialInstructions || ''}
                  onChange={(e) => updatePlanField('specialInstructions', e.target.value)}
                  placeholder="e.g., Vegetarian only, keep volume gentle for elders"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
                <Textarea
                  label="Activities (one per line)"
                  rows={4}
                  value={joinLines(plan.activities)}
                  onChange={(e) => updatePlanField('activities', parseLines(e.target.value))}
                  placeholder="Welcome chai&#10;Cake cutting&#10;Family trivia"
                />
                <Textarea
                  label="Food & Catering Preferences"
                  rows={4}
                  value={joinLines(plan.foodCatering)}
                  onChange={(e) => updatePlanField('foodCatering', parseLines(e.target.value))}
                  placeholder="Chaat counter&#10;North Indian buffet&#10;Gulab jamun"
                />
                <Textarea
                  label="Decoration Preferences"
                  rows={4}
                  value={joinLines(plan.decorationPreferences)}
                  onChange={(e) =>
                    updatePlanField('decorationPreferences', parseLines(e.target.value))
                  }
                  placeholder="Marigold garlands&#10;Fairy lights&#10;Photo wall"
                />
                <Textarea
                  label="Sound & Music Needs"
                  rows={4}
                  value={joinLines(plan.soundMusicNeeds)}
                  onChange={(e) =>
                    updatePlanField('soundMusicNeeds', parseLines(e.target.value))
                  }
                  placeholder="Bluetooth speaker&#10;Cordless mic&#10;Retro playlist"
                />
              </div>
            </CardContent>
          </Card>

          {/* 10-Part AI Planner Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* 1. Event Timeline */}
            <Card padding="md">
              <CardHeader
                title="1. Event Timeline"
                subtitle="Editable run-of-show moments saved into your schedule."
                icon={<Clock className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-2.5">
                {(plan.timelineSuggestions || []).map((item, idx) => (
                  <div
                    key={`tl-${idx}`}
                    className="rounded-[8px] p-2.5 grid grid-cols-12 gap-2 items-center"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Input
                      aria-label="Timeline time"
                      value={item.time}
                      onChange={(e) => {
                        const next = [...(plan.timelineSuggestions || [])];
                        next[idx] = { ...item, time: e.target.value };
                        updatePlanField('timelineSuggestions', next);
                      }}
                      placeholder="7:00 PM"
                      containerClassName="col-span-4 sm:col-span-3"
                    />
                    <Input
                      aria-label="Timeline activity"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...(plan.timelineSuggestions || [])];
                        next[idx] = { ...item, title: e.target.value };
                        updatePlanField('timelineSuggestions', next);
                      }}
                      placeholder="Activity title"
                      containerClassName="col-span-6 sm:col-span-7"
                    />
                    <div className="col-span-2 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Remove timeline item"
                        onClick={() =>
                          updatePlanField(
                            'timelineSuggestions',
                            (plan.timelineSuggestions || []).filter((_, i) => i !== idx)
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    updatePlanField('timelineSuggestions', [
                      ...(plan.timelineSuggestions || []),
                      { time: '8:00 PM', title: 'New Moment', durationMinutes: 30 },
                    ])
                  }
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Timeline Moment
                </Button>
              </CardContent>
            </Card>

            {/* 2 & 3. Hosting Script & Welcome Message */}
            <Card padding="md">
              <CardHeader
                title="2. Hosting Script & 3. Welcome Message"
                subtitle="Used by AI Host & your Public Guest Portal welcome banner."
                icon={<Mic className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-3">
                <Textarea
                  label="3. Guest Welcome Message"
                  rows={3}
                  value={plan.welcomeMessage || ''}
                  onChange={(e) => updatePlanField('welcomeMessage', e.target.value)}
                  placeholder="Warm welcome message displayed on your Guest Portal..."
                />
                <Textarea
                  label="2. AI Emcee Hosting Script"
                  rows={5}
                  value={plan.hostingScript || ''}
                  onChange={(e) => updatePlanField('hostingScript', e.target.value)}
                  placeholder="Opening script for the AI Host..."
                />
              </CardContent>
            </Card>

            {/* 4 & 5. Guest Engagement & Games */}
            <Card padding="md">
              <CardHeader
                title="4. Guest Engagement & 5. Games & Entertainment"
                subtitle="Icebreakers and family-friendly entertainment ideas."
                icon={<Gamepad2 className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-3">
                <Textarea
                  label="4. Guest Engagement Activities (one per line)"
                  rows={4}
                  value={joinLines(plan.guestEngagementActivities)}
                  onChange={(e) =>
                    updatePlanField('guestEngagementActivities', parseLines(e.target.value))
                  }
                />
                <Textarea
                  label="5. Games & Entertainment (one per line)"
                  rows={4}
                  value={joinLines(plan.gamesAndEntertainment)}
                  onChange={(e) =>
                    updatePlanField('gamesAndEntertainment', parseLines(e.target.value))
                  }
                />
              </CardContent>
            </Card>

            {/* 6. Announcement Schedule */}
            <Card padding="md">
              <CardHeader
                title="6. Announcement Schedule"
                subtitle="Loaded into Introvert Mode & saved as initial draft announcements."
                icon={<Megaphone className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-2.5">
                {(plan.announcementSchedule || []).map((item, idx) => (
                  <div
                    key={`ann-${idx}`}
                    className="rounded-[8px] p-2.5 space-y-2"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Announcement cue time"
                        value={item.time}
                        onChange={(e) => {
                          const next = [...(plan.announcementSchedule || [])];
                          next[idx] = { ...item, time: e.target.value };
                          updatePlanField('announcementSchedule', next);
                        }}
                        placeholder="7:30 PM"
                        containerClassName="w-28"
                      />
                      <Input
                        aria-label="Announcement cue title"
                        value={item.cue}
                        onChange={(e) => {
                          const next = [...(plan.announcementSchedule || [])];
                          next[idx] = { ...item, cue: e.target.value };
                          updatePlanField('announcementSchedule', next);
                        }}
                        placeholder="Cake Cutting Call"
                        containerClassName="flex-1"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Remove announcement cue"
                        onClick={() =>
                          updatePlanField(
                            'announcementSchedule',
                            (plan.announcementSchedule || []).filter((_, i) => i !== idx)
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <Textarea
                      rows={2}
                      value={item.script}
                      onChange={(e) => {
                        const next = [...(plan.announcementSchedule || [])];
                        next[idx] = { ...item, script: e.target.value };
                        updatePlanField('announcementSchedule', next);
                      }}
                      placeholder="Exact script for the AI Host to announce..."
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    updatePlanField('announcementSchedule', [
                      ...(plan.announcementSchedule || []),
                      {
                        time: '8:30 PM',
                        cue: 'Special Moment Cue',
                        script: 'Everyone, please gather around as we begin our next celebration moment!',
                      },
                    ])
                  }
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Announcement Cue
                </Button>
              </CardContent>
            </Card>

            {/* 7 & 9. Preparation Checklist & Event-Day Checklist */}
            <Card padding="md">
              <CardHeader
                title="7. Preparation & 9. Event-Day Checklists"
                subtitle="Step-by-step readiness without overwhelm."
                icon={<ListChecks className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-3">
                <Textarea
                  label="7. Preparation Checklist (before the event, one per line)"
                  rows={4}
                  value={joinLines(plan.preparationChecklist)}
                  onChange={(e) =>
                    updatePlanField('preparationChecklist', parseLines(e.target.value))
                  }
                />
                <Textarea
                  label="9. Event-Day Checklist (on the day, one per line)"
                  rows={4}
                  value={joinLines(plan.eventDayChecklist)}
                  onChange={(e) =>
                    updatePlanField('eventDayChecklist', parseLines(e.target.value))
                  }
                />
              </CardContent>
            </Card>

            {/* 8 & 10. Shopping & Vendor Needs + Post-Event Follow-Ups */}
            <Card padding="md">
              <CardHeader
                title="8. Shopping & Vendor Needs + 10. Follow-Ups"
                subtitle="Suggested items only — never confirmed bookings or invented costs."
                icon={<ShoppingBag className="h-4 w-4" />}
                action={<SuggestionBadge />}
              />
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <span className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    8. Shopping &amp; Vendor Needs (AI Suggestion — Unconfirmed)
                  </span>
                  {(plan.shoppingAndVendorNeeds || []).map((need, idx) => (
                    <div
                      key={`need-${idx}`}
                      className="rounded-[8px] p-2 grid grid-cols-12 gap-2 items-center"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <Input
                        aria-label="Shopping item"
                        value={need.item}
                        onChange={(e) => {
                          const next = [...(plan.shoppingAndVendorNeeds || [])];
                          next[idx] = { ...need, item: e.target.value, isSuggestedOnly: true };
                          updatePlanField('shoppingAndVendorNeeds', next);
                        }}
                        placeholder="Item or service"
                        containerClassName="col-span-6"
                      />
                      <Input
                        aria-label="Item category"
                        value={need.category}
                        onChange={(e) => {
                          const next = [...(plan.shoppingAndVendorNeeds || [])];
                          next[idx] = { ...need, category: e.target.value, isSuggestedOnly: true };
                          updatePlanField('shoppingAndVendorNeeds', next);
                        }}
                        placeholder="catering / decor"
                        containerClassName="col-span-4"
                      />
                      <div className="col-span-2 flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Remove item"
                          onClick={() =>
                            updatePlanField(
                              'shoppingAndVendorNeeds',
                              (plan.shoppingAndVendorNeeds || []).filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      updatePlanField('shoppingAndVendorNeeds', [
                        ...(plan.shoppingAndVendorNeeds || []),
                        { item: 'New Suggested Item', category: 'other', isSuggestedOnly: true },
                      ])
                    }
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Add Suggested Need
                  </Button>
                </div>

                <Textarea
                  label="10. Post-Event Follow-Ups (one per line)"
                  rows={4}
                  value={joinLines(plan.postEventFollowUps)}
                  onChange={(e) =>
                    updatePlanField('postEventFollowUps', parseLines(e.target.value))
                  }
                  placeholder="Share photo album link with guests&#10;Send thank-you messages"
                />
              </CardContent>
            </Card>
          </div>

          {/* Save & Launch Footer Bar */}
          <Card
            padding="md"
            style={{
              background: 'var(--accent-subtle)',
              borderColor: 'var(--accent-border)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Heart className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  Ready to launch {plan.title || 'your personal event'}?
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Saves your timeline, FAQs, draft announcements, and Introvert Mode settings into
                  your Personal Workspace.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={isSaving}
                  onClick={() => handleSaveAndLaunch('overview')}
                  leftIcon={<CheckSquare className="h-4 w-4" />}
                >
                  Save &amp; View Overview
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={isSaving}
                  onClick={() => handleSaveAndLaunch('stage-host')}
                  leftIcon={<Rocket className="h-4 w-4" />}
                >
                  Save &amp; Launch My Event
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
