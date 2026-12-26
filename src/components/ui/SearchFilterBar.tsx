'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { Input } from './Input';

export interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  resultCount?: number | string;
  onClear?: () => void;
  className?: string;
  children?: React.ReactNode;
}

export function SearchFilterBar({
  searchValue,
  onSearchChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  filters,
  actions,
  resultCount,
  onClear,
  className = '',
  children,
}: SearchFilterBarProps) {
  const handleClear = () => {
    onSearchChange('');
    onClear?.();
  };

  return (
    <div
      className={[
        'flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-[12px] p-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: 'var(--bg-surface-1)',
        border: '1px solid var(--border-default)',
      }}
    >
      <div className="flex flex-1 flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
        <div className="flex-1 min-w-[200px]">
          <Input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            leftIcon={<Search className="h-3.5 w-3.5" />}
            rightElement={
              searchValue ? (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear search"
                  className="flex h-6 w-6 items-center justify-center rounded-[6px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
        </div>

        {(filters || children) && (
          <div className="flex flex-wrap items-center gap-2">{filters || children}</div>
        )}
      </div>

      {(resultCount !== undefined || actions) && (
        <div className="flex items-center justify-between lg:justify-end gap-2.5 flex-shrink-0">
          {resultCount !== undefined && (
            <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
              {resultCount} {typeof resultCount === 'number' ? (resultCount === 1 ? 'result' : 'results') : ''}
            </span>
          )}
          {actions}
        </div>
      )}
    </div>
  );
}
