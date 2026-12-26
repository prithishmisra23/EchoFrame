'use client';

import React from 'react';

export type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
}

const BADGE_STYLES: Record<BadgeVariant, React.CSSProperties> = {
  neutral: {
    background: 'var(--bg-surface-2)',
    color: 'var(--text-secondary)',
    border: '1px solid var(--border-default)',
  },
  accent: {
    background: 'var(--accent-subtle)',
    color: 'var(--accent)',
    border: '1px solid var(--accent-border)',
  },
  success: {
    background: 'var(--status-success-bg)',
    color: 'var(--status-success)',
    border: '1px solid var(--status-success-border)',
  },
  warning: {
    background: 'var(--status-warning-bg)',
    color: 'var(--status-warning)',
    border: '1px solid var(--status-warning-border)',
  },
  danger: {
    background: 'var(--status-danger-bg)',
    color: 'var(--status-danger)',
    border: '1px solid var(--status-danger-border)',
  },
  info: {
    background: 'var(--status-info-bg)',
    color: 'var(--status-info)',
    border: '1px solid var(--status-info-border)',
  },
};

const DOT_COLORS: Record<BadgeVariant, string> = {
  neutral: 'var(--text-tertiary)',
  accent: 'var(--accent)',
  success: 'var(--status-success)',
  warning: 'var(--status-warning)',
  danger: 'var(--status-danger)',
  info: 'var(--status-info)',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
};

export function Badge({
  variant = 'neutral',
  size = 'sm',
  dot = false,
  className = '',
  style,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 font-medium rounded-[6px] whitespace-nowrap leading-none',
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      style={{
        ...BADGE_STYLES[variant],
        ...style,
      }}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full flex-shrink-0"
          style={{ background: DOT_COLORS[variant] }}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export interface StatusIndicatorProps {
  status: BadgeVariant;
  label: string;
  pulse?: boolean;
  className?: string;
}

export function StatusIndicator({
  status,
  label,
  pulse = false,
  className = '',
}: StatusIndicatorProps) {
  return (
    <span
      className={['inline-flex items-center gap-1.5 text-xs font-medium', className]
        .filter(Boolean)
        .join(' ')}
      style={{ color: DOT_COLORS[status] }}
    >
      <span
        className={[
          'h-2 w-2 rounded-full flex-shrink-0',
          pulse ? 'animate-pulse' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ background: DOT_COLORS[status] }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
