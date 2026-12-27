'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import QRCode from 'qrcode';
import { Project, PublicPortalConfig } from '@/lib/types';
import { deriveEventLifecycleStatus } from '@/lib/selectors';
import { useEchoFrame } from '@/lib/store';
import {
  Badge,
  Button,
  Dialog,
  Input,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  QrCode,
  Save,
  ShieldCheck,
} from 'lucide-react';

export interface QrShareDialogProps {
  project: Project;
  open?: boolean;
  onClose: () => void;
}

const DEFAULT_PUBLIC_CONFIG: PublicPortalConfig = {
  publicEnabled: true,
  showSchedule: true,
  showSpeakers: true,
  showVenue: true,
  showWifi: false,
  showAnnouncements: true,
  showQa: true,
  showAssistant: true,
  showDecorationsPreview: false,
  showSponsors: true,
  showPolicies: true,
  customWelcomeBanner: '',
};

type BooleanConfigKey = Exclude<keyof PublicPortalConfig, 'customWelcomeBanner'>;

const VISIBILITY_TOGGLES: Array<{
  key: BooleanConfigKey;
  label: string;
  description: string;
}> = [
  {
    key: 'publicEnabled',
    label: 'Public Guest Portal Enabled',
    description: 'Master switch allowing guests to view this event without signing in.',
  },
  {
    key: 'showVenue',
    label: 'Venue & Location Details',
    description: 'Show venue name, address, halls, and facilities.',
  },
  {
    key: 'showSchedule',
    label: 'Event Schedule & Timeline',
    description: 'Show sessions, timings, and live/upcoming status.',
  },
  {
    key: 'showSpeakers',
    label: 'Speakers / Host Lineup',
    description: 'Show public speaker names, titles, and bios (never private emails/phones).',
  },
  {
    key: 'showAnnouncements',
    label: 'Approved Announcements',
    description: 'Display moderator-approved stage & guest updates.',
  },
  {
    key: 'showPolicies',
    label: 'Important Instructions & Policies',
    description: 'Show guest guidelines, rules, and custom welcome banner.',
  },
  {
    key: 'showAssistant',
    label: 'AI Guest Concierge',
    description: 'Allow guests to ask grounded multilingual questions.',
  },
  {
    key: 'showQa',
    label: 'Live Guest Q&A',
    description: 'Allow guests to submit questions for review and view approved Q&A.',
  },
  {
    key: 'showWifi',
    label: 'Guest Wi-Fi Credentials',
    description: 'Display venue Wi-Fi SSID and password to attendees.',
  },
  {
    key: 'showSponsors',
    label: 'Sponsors & Partners',
    description: 'Display partner booths and sponsor tiers.',
  },
  {
    key: 'showDecorationsPreview',
    label: 'Decoration Theme Preview',
    description: 'Show public theme swatches only (never costs or internal notes).',
  },
];

export function QrShareDialog({
  project,
  open = true,
  onClose,
}: QrShareDialogProps) {
  const { updateProject } = useEchoFrame();
  const { toast } = useToast();
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ''
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const mergedConfig = useMemo<PublicPortalConfig>(
    () => ({
      ...DEFAULT_PUBLIC_CONFIG,
      ...(project.publicConfig || {}),
    }),
    [project.publicConfig]
  );

  const [bannerOverride, setBannerOverride] = useState<{
    projectId: string;
    value: string;
  } | null>(null);
  const bannerDraft =
    bannerOverride?.projectId === project.id
      ? bannerOverride.value
      : mergedConfig.customWelcomeBanner || '';

  const publicPath = useMemo(
    () => `/event/${encodeURIComponent(project.id)}`,
    [project.id]
  );

  const publicUrl = useMemo(() => {
    if (!origin) return publicPath;
    return `${origin}${publicPath}`;
  }, [origin, publicPath]);

  useEffect(() => {
    if (!open || !publicUrl) return;
    let active = true;

    async function generateQr() {
      try {
        setQrError(null);
        const urlForQr =
          typeof window !== 'undefined' && !publicUrl.startsWith('http')
            ? `${window.location.origin}${publicPath}`
            : publicUrl;

        const dataUrl = await QRCode.toDataURL(urlForQr, {
          width: 300,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#151922',
            light: '#FFFFFF',
          },
        });
        if (active) {
          setQrDataUrl(dataUrl);
        }
      } catch (err) {
        if (active) {
          setQrError(
            err instanceof Error ? err.message : 'Unable to generate QR code.'
          );
        }
      }
    }

    void generateQr();
    return () => {
      active = false;
    };
  }, [open, publicUrl, publicPath]);

  const handleToggleVisibility = (key: BooleanConfigKey) => {
    const nextConfig: PublicPortalConfig = {
      ...mergedConfig,
      [key]: !mergedConfig[key],
      customWelcomeBanner: bannerDraft.trim() || undefined,
    };
    updateProject({
      ...project,
      publicConfig: nextConfig,
    });
    toast({
      title: 'Public visibility updated',
      description: 'Saved to event settings for the public guest portal.',
      variant: 'success',
      durationMs: 2000,
    });
  };

  const handleSaveInstructions = () => {
    const nextConfig: PublicPortalConfig = {
      ...mergedConfig,
      customWelcomeBanner: bannerDraft.trim() || undefined,
    };
    updateProject({
      ...project,
      publicConfig: nextConfig,
    });
    toast({
      title: 'Guest instructions saved',
      description: 'Updated welcome banner / important instructions on the public portal.',
      variant: 'success',
      durationMs: 2200,
    });
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast({
        title: 'Public event link copied',
        description: publicUrl,
        variant: 'success',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: 'Copy unavailable',
        description: 'Select and copy the public URL manually.',
        variant: 'warning',
      });
    }
  };

  const handleOpenPublicPage = () => {
    window.open(publicPath, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${project.publicSlug || project.id}-attendee-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const lifecycle = deriveEventLifecycleStatus(project);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Share Public Guest Portal & Visibility Controls"
      description="Control exactly what guests can see without signing in, then share this QR code or URL."
      footer={
        <div className="flex w-full items-center justify-between gap-2 flex-wrap">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <div className="flex items-center gap-2">
            {qrDataUrl && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={handleDownloadQr}
              >
                Download QR
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
              onClick={handleOpenPublicPage}
            >
              Open Public Event Page
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Event Summary Header */}
        <div
          className="rounded-[10px] p-3 flex items-center justify-between gap-3 flex-wrap"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="min-w-0">
            <div
              className="text-sm font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {project.title}
            </div>
            <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
              {project.date} · {project.locationOrPlatform}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={mergedConfig.publicEnabled ? 'success' : 'danger'}
              size="sm"
              dot
            >
              {mergedConfig.publicEnabled ? 'Portal Live' : 'Portal Disabled'}
            </Badge>
            <Badge
              variant={
                lifecycle === 'Live'
                  ? 'success'
                  : lifecycle === 'Preparing'
                  ? 'warning'
                  : 'info'
              }
              size="sm"
            >
              {lifecycle}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Left: QR Code & URL */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex flex-col items-center justify-center py-1">
              <div
                className="rounded-[14px] p-3.5 flex flex-col items-center justify-center"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                {qrError ? (
                  <div className="w-44 h-44 flex flex-col items-center justify-center text-center p-4">
                    <QrCode className="h-8 w-8 mb-2" style={{ color: 'var(--status-danger)' }} />
                    <p className="text-xs" style={{ color: '#151922' }}>
                      {qrError}
                    </p>
                  </div>
                ) : qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${project.title} public attendee page`}
                    className="w-44 h-44 block"
                  />
                ) : (
                  <div
                    className="w-44 h-44 flex items-center justify-center text-xs"
                    style={{ color: '#697386' }}
                  >
                    Generating QR code...
                  </div>
                )}
              </div>
              <span className="mt-2 text-[11px] text-center" style={{ color: 'var(--text-tertiary)' }}>
                Scan with any phone camera to open the guest portal
              </span>
            </div>

            <div className="flex items-end gap-2">
              <Input
                label="Public Guest URL"
                value={publicUrl}
                readOnly
                onClick={(e) => (e.target as HTMLInputElement).select()}
                containerClassName="flex-1"
                className="font-mono text-xs"
              />
              <Button
                variant={copied ? 'primary' : 'secondary'}
                size="md"
                leftIcon={
                  copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
                }
                onClick={handleCopyLink}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          {/* Right: Public Visibility Controls */}
          <div
            className="md:col-span-7 rounded-[10px] p-3.5 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Public Visibility Controls
                </span>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                Auto-saves to backend
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {VISIBILITY_TOGGLES.map((item) => {
                const checked = Boolean(mergedConfig[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-start gap-2 rounded-[8px] p-2 cursor-pointer transition-default"
                    style={{
                      background: checked ? 'var(--bg-surface-1)' : 'transparent',
                      border: `1px solid ${
                        checked ? 'var(--accent-border)' : 'var(--border-subtle)'
                      }`,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleVisibility(item.key)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div
                        className="text-[11px] font-semibold leading-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.label}
                      </div>
                      <div
                        className="text-[10px] leading-snug mt-0.5"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        {item.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="space-y-2 pt-1" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <Textarea
                label="Important Guest Instructions / Welcome Banner"
                rows={2}
                value={bannerDraft}
                onChange={(e) =>
                  setBannerOverride({ projectId: project.id, value: e.target.value })
                }
                placeholder="e.g., Gate 2 entry opens at 6:30 PM. Dress code: Festive Indian. Please reach out to help desk for wheelchair access."
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleSaveInstructions}
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                >
                  Save Instructions
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Privacy Notice */}
        <div
          className="rounded-[10px] p-3 flex items-start gap-2.5 text-xs"
          style={{
            background: 'var(--status-info-bg)',
            border: '1px solid var(--status-info-border)',
            color: 'var(--text-secondary)',
          }}
        >
          <ShieldCheck
            className="h-4 w-4 flex-shrink-0 mt-0.5"
            style={{ color: 'var(--status-info)' }}
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            <strong style={{ color: 'var(--text-primary)' }}>Strict Public Boundary Enforced:</strong>{' '}
            Guests never see budgets, client records, private phone numbers/emails, vendor
            quotations or payments, decoration internal notes, or operational incidents.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
