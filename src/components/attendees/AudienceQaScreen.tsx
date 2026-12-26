'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { getPendingQaCount } from '@/lib/selectors';
import type { QaQuestion } from '@/lib/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  SearchFilterBar,
  Select,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Ban,
  Check,
  CheckCircle2,
  Layers,
  MessageSquare,
  MonitorPlay,
  Pin,
  Send,
  Sparkles,
} from 'lucide-react';

const PRIORITY_RANK: Record<QaQuestion['priority'], number> = {
  pinned: 0,
  high: 1,
  normal: 2,
};

export function AudienceQaScreen() {
  const {
    projects,
    qaQuestions,
    sarvamSettings,
    selectedProjectId,
    setSelectedProjectId,
    submitQaQuestion,
    moderateQaQuestion,
    setQaPriority,
  } = useEchoFrame();
  const { toast } = useToast();

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const activeEvent =
    eventProjects.find((p) => p.id === selectedProjectId) ||
    eventProjects[0] ||
    projects[0];

  const activeEventId = activeEvent?.id;
  const agenda = useMemo(() => activeEvent?.agenda || [], [activeEvent]);
  const attendees = useMemo(() => activeEvent?.attendees || [], [activeEvent]);

  // Submit form state
  const [qaSessionId, setQaSessionId] = useState('');
  const [qaAttendeeName, setQaAttendeeName] = useState<string | null>(null);
  const displayedAttendeeName = qaAttendeeName ?? (attendees[0]?.name || '');
  const [qaQuestionText, setQaQuestionText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  // Moderation tabs & filters
  const [activeTab, setActiveTab] = useState<
    'pending' | 'approved_answered' | 'rejected' | 'display'
  >('pending');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const projectQuestions = useMemo(
    () => qaQuestions.filter((q) => !activeEventId || q.projectId === activeEventId),
    [qaQuestions, activeEventId]
  );

  // Duplicate grouping count map
  const duplicateGroupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of projectQuestions) {
      if (q.duplicateGroupId) {
        counts.set(q.duplicateGroupId, (counts.get(q.duplicateGroupId) || 0) + 1);
      }
    }
    return counts;
  }, [projectQuestions]);

  const pendingCount = useMemo(
    () => getPendingQaCount(qaQuestions, activeEventId),
    [qaQuestions, activeEventId]
  );

  const approvedAnsweredCount = useMemo(
    () =>
      projectQuestions.filter((q) => q.status === 'approved' || q.status === 'answered').length,
    [projectQuestions]
  );

  const rejectedCount = useMemo(
    () => projectQuestions.filter((q) => q.status === 'rejected').length,
    [projectQuestions]
  );

  const filterAndSort = useCallback(
    (list: QaQuestion[]) => {
      const q = searchQuery.trim().toLowerCase();
      return list
        .filter((item) => sessionFilter === 'all' || item.sessionId === sessionFilter)
        .filter((item) => {
          if (!q) return true;
          return (
            item.questionText.toLowerCase().includes(q) ||
            item.attendeeName.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            (item.sessionTitle || '').toLowerCase().includes(q)
          );
        })
        .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    },
    [searchQuery, sessionFilter]
  );

  const pendingList = useMemo(
    () => filterAndSort(projectQuestions.filter((q) => q.status === 'pending')),
    [filterAndSort, projectQuestions]
  );

  const approvedAnsweredList = useMemo(
    () =>
      filterAndSort(
        projectQuestions.filter((q) => q.status === 'approved' || q.status === 'answered')
      ),
    [filterAndSort, projectQuestions]
  );

  const rejectedList = useMemo(
    () => filterAndSort(projectQuestions.filter((q) => q.status === 'rejected')),
    [filterAndSort, projectQuestions]
  );

  const handleSubmitQa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaQuestionText.trim() || !activeEvent || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitNotice(null);
    const selectedSess = agenda.find((s) => s.id === qaSessionId);

    try {
      const res = await fetch('/api/intelligence/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: qaQuestionText.trim(),
          existingQuestions: projectQuestions,
          sessionTitle: selectedSess?.title,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();

      const category = res.ok && data.category ? data.category : 'general';
      const duplicateGroupId =
        res.ok && data.duplicateGroupId ? data.duplicateGroupId : undefined;
      const similarCount = duplicateGroupId
        ? (duplicateGroupCounts.get(duplicateGroupId) || 1) + 1
        : 1;
      const priority: QaQuestion['priority'] =
        res.ok && data.suggestedPriority ? data.suggestedPriority : 'normal';

      submitQaQuestion({
        projectId: activeEvent.id,
        sessionId: selectedSess?.id,
        sessionTitle: selectedSess?.title,
        attendeeName: displayedAttendeeName.trim() || 'Anonymous Attendee',
        questionText: qaQuestionText.trim(),
        category,
        duplicateGroupId,
        similarCount,
        priority,
        status: 'pending',
        moderatorNote:
          data.isDuplicate && data.similarityReason ? data.similarityReason : undefined,
      });

      const msg = data.isDuplicate
        ? `Submitted under "${category}" and grouped with ${similarCount - 1} similar question(s).`
        : `Submitted for moderator review under "${category}".`;
      setSubmitNotice(msg);
      toast({ title: 'Question queued for review', description: msg, variant: 'success' });
      setQaQuestionText('');
      setActiveTab('pending');
    } catch {
      submitQaQuestion({
        projectId: activeEvent.id,
        sessionId: selectedSess?.id,
        sessionTitle: selectedSess?.title,
        attendeeName: displayedAttendeeName.trim() || 'Anonymous Attendee',
        questionText: qaQuestionText.trim(),
        category: 'general',
        status: 'pending',
      });
      setSubmitNotice('Question submitted to the Needs Review queue.');
      toast({ title: 'Question submitted', variant: 'success' });
      setQaQuestionText('');
      setActiveTab('pending');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleModerate = (q: QaQuestion, nextStatus: QaQuestion['status']) => {
    moderateQaQuestion(q.id, nextStatus);
    toast({
      title:
        nextStatus === 'approved'
          ? 'Question approved for audience display'
          : nextStatus === 'answered'
          ? 'Question marked answered'
          : 'Question rejected',
      variant: nextStatus === 'rejected' ? 'info' : 'success',
      durationMs: 2500,
    });
  };

  const renderQuestionCard = (q: QaQuestion) => {
    const groupCount = q.duplicateGroupId
      ? Math.max(q.similarCount || 1, duplicateGroupCounts.get(q.duplicateGroupId) || 1)
      : q.similarCount || 1;

    const statusBadgeVariant =
      q.status === 'approved'
        ? 'success'
        : q.status === 'answered'
        ? 'info'
        : q.status === 'rejected'
        ? 'danger'
        : 'warning';

    return (
      <Card
        key={q.id}
        padding="sm"
        style={{
          borderColor: q.priority === 'pinned' ? 'var(--accent)' : undefined,
        }}
      >
        <div className="space-y-3">
          {/* Badges Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={statusBadgeVariant} size="sm" dot>
                {q.status === 'pending' ? 'Needs Review' : q.status.toUpperCase()}
              </Badge>
              {q.priority === 'pinned' && (
                <Badge variant="accent" size="sm">
                  <Pin className="h-3 w-3" />
                  <span>Pinned</span>
                </Badge>
              )}
              {q.priority === 'high' && (
                <Badge variant="warning" size="sm">
                  High Priority
                </Badge>
              )}
              <Badge variant="neutral" size="sm">
                {q.category}
              </Badge>
              {(groupCount > 1 || q.duplicateGroupId) && (
                <Badge variant="warning" size="sm">
                  <Layers className="h-3 w-3" />
                  <span>
                    {groupCount} similar{q.duplicateGroupId ? ` · ${q.duplicateGroupId}` : ''}
                  </span>
                </Badge>
              )}
            </div>
            <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
              {q.createdAt}
            </span>
          </div>

          {/* Question Text */}
          <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {q.questionText}
          </p>

          {/* Meta */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div style={{ color: 'var(--text-secondary)' }}>
              Asked by <strong style={{ color: 'var(--text-primary)' }}>{q.attendeeName}</strong>
              {q.sessionTitle && <span> · {q.sessionTitle}</span>}
            </div>
            {q.moderatorNote && (
              <span className="text-[11px] font-mono" style={{ color: 'var(--accent)' }}>
                {q.moderatorNote}
              </span>
            )}
          </div>

          {/* Moderation & Priority Controls */}
          <div
            className="pt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {q.status !== 'approved' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleModerate(q, 'approved')}
                  leftIcon={<Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />}
                >
                  Approve
                </Button>
              )}
              {q.status !== 'answered' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleModerate(q, 'answered')}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                >
                  Mark Answered
                </Button>
              )}
              {q.status !== 'rejected' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleModerate(q, 'rejected')}
                  leftIcon={<Ban className="h-3.5 w-3.5" />}
                >
                  Reject
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                Priority:
              </span>
              {(['normal', 'high', 'pinned'] as const).map((prio) => {
                const active = q.priority === prio;
                return (
                  <button
                    key={prio}
                    type="button"
                    onClick={() => setQaPriority(q.id, prio)}
                    className="px-2 py-1 rounded-[6px] text-[11px] font-medium capitalize transition-default cursor-pointer"
                    style={{
                      background: active ? 'var(--accent)' : 'var(--bg-surface-0)',
                      color: active ? 'var(--text-inverse)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border-default)'}`,
                    }}
                  >
                    {prio}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-heading flex items-center gap-2">
              <MessageSquare className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Audience Q&amp;A &amp; Moderation</span>
            </h1>
            {pendingCount > 0 && (
              <Badge variant="warning" size="sm">
                {pendingCount} Needs Review
              </Badge>
            )}
          </div>
          <p className="text-body mt-1 max-w-2xl">
            Collect audience questions, automatically categorize and group duplicates, prioritize stage topics, and preview the live audience display.
          </p>
        </div>

        <Select
          aria-label="Select Event"
          value={activeEvent?.id || ''}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          options={projects.map((p) => ({ value: p.id, label: p.title }))}
          containerClassName="min-w-[220px]"
        />
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Submit Question Form */}
        <div className="lg:col-span-4">
          <Card padding="md">
            <CardHeader
              icon={<Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title="Submit Audience Question"
              subtitle="Auto-categorized and checked for similar questions before moderation."
            />
            <CardContent>
              <form onSubmit={(e) => void handleSubmitQa(e)} className="space-y-3.5">
                <Select
                  label="Session (Optional)"
                  value={qaSessionId}
                  onChange={(e) => setQaSessionId(e.target.value)}
                  options={[
                    { value: '', label: 'General Event Q&A' },
                    ...agenda.map((s) => ({
                      value: s.id,
                      label: `${s.time} — ${s.title}`,
                    })),
                  ]}
                />

                <Input
                  label="Attendee Name"
                  required
                  value={displayedAttendeeName}
                  onChange={(e) => setQaAttendeeName(e.target.value)}
                  placeholder="Your name or team"
                />

                <Textarea
                  label="Question"
                  required
                  rows={4}
                  value={qaQuestionText}
                  onChange={(e) => setQaQuestionText(e.target.value)}
                  placeholder="Type a question for the speaker or stage moderators..."
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  fullWidth
                  loading={isSubmitting}
                  disabled={!qaQuestionText.trim()}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  {isSubmitting ? 'Categorizing & Submitting…' : 'Submit Question'}
                </Button>
              </form>

              {submitNotice && (
                <div
                  className="rounded-[8px] p-3 text-xs font-medium"
                  style={{
                    background: 'var(--status-success-bg)',
                    border: '1px solid var(--status-success-border)',
                    color: 'var(--status-success)',
                  }}
                >
                  {submitNotice}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Moderation Queue & Audience Display */}
        <div className="lg:col-span-8 space-y-4">
          <SearchFilterBar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            placeholder="Search questions, attendees, categories..."
            ariaLabel="Search Q&A questions"
            filters={
              <Select
                aria-label="Filter by session"
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Sessions' },
                  ...agenda.map((s) => ({ value: s.id, label: s.title })),
                ]}
              />
            }
          />

          <Tabs
            value={activeTab}
            onChange={(id) => setActiveTab(id as typeof activeTab)}
            ariaLabel="Q&A moderation queues"
            items={[
              { id: 'pending', label: 'Needs Review', badge: pendingCount },
              {
                id: 'approved_answered',
                label: 'Approved & Answered',
                badge: approvedAnsweredCount,
              },
              { id: 'rejected', label: 'Rejected', badge: rejectedCount },
              {
                id: 'display',
                label: 'Audience Display Preview',
                icon: <MonitorPlay className="h-3.5 w-3.5" />,
              },
            ]}
          />

          <TabPanel id="pending" activeValue={activeTab} className="space-y-3">
            {pendingList.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title="No questions awaiting review"
                description="New audience submissions will appear here for approval and priority tagging."
              />
            ) : (
              pendingList.map(renderQuestionCard)
            )}
          </TabPanel>

          <TabPanel id="approved_answered" activeValue={activeTab} className="space-y-3">
            {approvedAnsweredList.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No approved or answered questions yet"
                description="Approve questions from the Needs Review queue to publish them to the stage feed."
              />
            ) : (
              approvedAnsweredList.map(renderQuestionCard)
            )}
          </TabPanel>

          <TabPanel id="rejected" activeValue={activeTab} className="space-y-3">
            {rejectedList.length === 0 ? (
              <EmptyState
                icon={<Ban className="h-5 w-5" />}
                title="No rejected questions"
                description="Rejected or off-topic submissions are archived here."
              />
            ) : (
              rejectedList.map(renderQuestionCard)
            )}
          </TabPanel>

          <TabPanel id="display" activeValue={activeTab} className="space-y-4">
            <Card padding="md">
              <CardHeader
                icon={<MonitorPlay className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                title={`Live Stage Q&A Display — ${activeEvent?.title || 'Event'}`}
                subtitle="Read-only preview showing pinned and approved questions visible to attendees and stage moderators."
                action={
                  <Badge variant="success" size="sm" dot>
                    {approvedAnsweredList.length} Live
                  </Badge>
                }
              />
              <CardContent>
                {approvedAnsweredList.length === 0 ? (
                  <EmptyState
                    icon={<MonitorPlay className="h-5 w-5" />}
                    title="Nothing on the Audience Display yet"
                    description="Approve questions in the Needs Review tab to display them here."
                  />
                ) : (
                  <div className="space-y-3">
                    {approvedAnsweredList.map((q) => {
                      const groupCount = q.duplicateGroupId
                        ? Math.max(
                            q.similarCount || 1,
                            duplicateGroupCounts.get(q.duplicateGroupId) || 1
                          )
                        : q.similarCount || 1;
                      return (
                        <div
                          key={q.id}
                          className="rounded-[10px] p-4 space-y-2"
                          style={{
                            background:
                              q.priority === 'pinned'
                                ? 'var(--accent-subtle)'
                                : 'var(--bg-surface-0)',
                            border: `1px solid ${
                              q.priority === 'pinned'
                                ? 'var(--accent-border)'
                                : 'var(--border-default)'
                            }`,
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {q.priority === 'pinned' && (
                                <Badge variant="accent" size="sm">
                                  <Pin className="h-3 w-3" />
                                  <span>On Stage Now</span>
                                </Badge>
                              )}
                              {q.priority === 'high' && (
                                <Badge variant="warning" size="sm">
                                  Up Next
                                </Badge>
                              )}
                              <Badge variant="neutral" size="sm">
                                {q.category}
                              </Badge>
                              {groupCount > 1 && (
                                <Badge variant="info" size="sm">
                                  {groupCount} attendees asked
                                </Badge>
                              )}
                            </div>
                            <Badge
                              variant={q.status === 'answered' ? 'info' : 'success'}
                              size="sm"
                            >
                              {q.status === 'answered' ? 'Answered' : 'Open'}
                            </Badge>
                          </div>

                          <p
                            className="text-sm font-semibold leading-snug"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {q.questionText}
                          </p>

                          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {q.attendeeName}
                            {q.sessionTitle ? ` · ${q.sessionTitle}` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabPanel>
        </div>
      </div>
    </div>
  );
}
