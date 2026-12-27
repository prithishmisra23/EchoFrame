'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import QRCode from 'qrcode';
import { Project } from '@/lib/types';
import { deriveEventLifecycleStatus } from '@/lib/selectors';
import {
  Badge,
  Button,
  Dialog,
  Input,
  useToast,
} from '@/components/ui';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ShieldCheck,
} from 'lucide-react';

export interface QrShareDialogProps {
  project: Project;
  open?: boolean;
  onClose: () => void;
}

export function QrShareDialog({
  project,
  open = true,
  onClose,
}: QrShareDialogProps) {
  const { toast } = useToast();
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ''
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
      size="md"
      title="Share Public Attendee Event Page"
      description="Attendees can scan this QR code or open the link without signing in to view live schedules, announcements, AI concierge, and Q&A."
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
          <Badge
            variant={
              lifecycle === 'Live'
                ? 'success'
                : lifecycle === 'Preparing'
                ? 'warning'
                : 'info'
            }
            size="sm"
            dot
          >
            {lifecycle}
          </Badge>
        </div>

        {/* QR Code Preview */}
        <div className="flex flex-col items-center justify-center py-2">
          <div
            className="rounded-[14px] p-4 flex flex-col items-center justify-center"
            style={{
              background: '#FFFFFF',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {qrError ? (
              <div className="w-52 h-52 flex flex-col items-center justify-center text-center p-4">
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
                className="w-52 h-52 block"
              />
            ) : (
              <div
                className="w-52 h-52 flex items-center justify-center text-xs"
                style={{ color: '#697386' }}
              >
                Generating QR code...
              </div>
            )}
          </div>
          <span className="mt-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Scan with any phone camera to open the attendee portal
          </span>
        </div>

        {/* Shareable URL & Copy */}
        <div className="flex items-end gap-2">
          <Input
            label="Public Attendee URL"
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
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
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
            <strong style={{ color: 'var(--text-primary)' }}>Public Boundary Enforced:</strong>{' '}
            Attendees only see the event schedule, approved announcements, halls, FAQs, sponsors,
            policies, AI Concierge, and Q&amp;A. Private incidents, internal notes, and staff or
            vendor contacts are never exposed.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
