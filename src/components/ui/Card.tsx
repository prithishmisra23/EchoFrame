'use client';

import React from 'react';
import { Badge, BadgeVariant } from './Badge';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function Card({
  padding = 'md',
  interactive = false,
  className = '',
  style,
  onClick,
  onKeyDown,
  children,
  ...props
}: CardProps) {
  const isClickable = Boolean(onClick) || interactive;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (onClick && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onClick(event as unknown as React.MouseEvent<HTMLDivElement>);
    }
    onKeyDown?.(event);
  };

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : onKeyDown}
      className={[
        'rounded-[12px] transition-default',
        PADDING_CLASSES[padding],
        isClickable
          ? 'cursor-pointer hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: 'var(--bg-surface-1)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-sm)',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  bordered?: boolean;
  className?: string;
}

export function CardHeader({
  title,
  subtitle,
  icon,
  action,
  bordered = true,
  className = '',
}: CardHeaderProps) {
  return (
    <div
      className={[
        'flex items-start justify-between gap-3',
        bordered ? 'pb-3 mb-3' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={bordered ? { borderBottom: '1px solid var(--border-subtle)' } : undefined}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && (
          <div
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px]"
            style={{
              background: 'var(--bg-surface-2)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h3
            className="text-sm font-semibold leading-snug truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}

export type CardContentProps = React.HTMLAttributes<HTMLDivElement>;

export function CardContent({ className = '', children, ...props }: CardContentProps) {
  return (
    <div className={['space-y-3', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  );
}

export interface KpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  trend?: string;
  status?: BadgeVariant;
  icon?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

const KPI_ICON_STYLES: Record<BadgeVariant, React.CSSProperties> = {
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

export function KpiCard({
  label,
  value,
  subtitle,
  trend,
  status = 'neutral',
  icon,
  onClick,
  className = '',
}: KpiCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium leading-snug" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
        {icon && (
          <span
            className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[8px]"
            style={KPI_ICON_STYLES[status]}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <span
          className="text-2xl font-semibold tracking-tight tabular-nums"
          style={{ color: 'var(--text-primary)' }}
        >
          {value}
        </span>
        {trend && (
          <Badge variant={status} size="sm">
            {trend}
          </Badge>
        )}
      </div>

      {subtitle && (
        <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--text-tertiary)' }}>
          {subtitle}
        </p>
      )}
    </>
  );

  const sharedStyle: React.CSSProperties = {
    background: 'var(--bg-surface-1)',
    border: '1px solid var(--border-default)',
    boxShadow: 'var(--shadow-sm)',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={[
          'w-full text-left rounded-[12px] p-4 transition-default cursor-pointer',
          'hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]',
          className,
        ].join(' ')}
        style={sharedStyle}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={['rounded-[12px] p-4', className].join(' ')} style={sharedStyle}>
      {content}
    </div>
  );
}
