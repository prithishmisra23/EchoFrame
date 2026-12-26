'use client';

import React from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center text-center rounded-[12px] px-6 py-10',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: 'var(--bg-surface-0)',
        border: '1px dashed var(--border-strong)',
      }}
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-[8px] mb-3"
        style={{
          background: 'var(--bg-surface-1)',
          color: 'var(--text-tertiary)',
          border: '1px solid var(--border-default)',
        }}
        aria-hidden="true"
      >
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      {description && (
        <p className="mt-1 text-xs max-w-md leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Unable to load data',
  description,
  onRetry,
  retryLabel = 'Try again',
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={[
        'flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[12px] p-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: 'var(--status-danger-bg)',
        border: '1px solid var(--status-danger-border)',
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <AlertCircle
          className="h-5 w-5 flex-shrink-0 mt-0.5"
          style={{ color: 'var(--status-danger)' }}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--status-danger)' }}>
            {title}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {description}
          </p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          className="self-start sm:self-center flex-shrink-0"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export interface LoadingStateProps {
  label?: string;
  rows?: number;
  variant?: 'spinner' | 'skeleton';
  className?: string;
}

export function LoadingState({
  label = 'Loading...',
  rows = 3,
  variant = 'spinner',
  className = '',
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <div
        role="status"
        aria-label={label}
        className={['space-y-2.5', className].filter(Boolean).join(' ')}
      >
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="h-12 rounded-[10px] animate-pulse"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={[
        'flex items-center justify-center gap-2.5 py-10 text-xs font-medium',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ color: 'var(--text-secondary)' }}
    >
      <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
