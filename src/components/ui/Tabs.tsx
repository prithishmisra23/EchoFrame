'use client';

import React, { useId, useRef } from 'react';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  variant?: 'underline' | 'segmented';
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function Tabs({
  items,
  value,
  onChange,
  variant = 'underline',
  size = 'md',
  ariaLabel = 'Tabs',
  className = '',
}: TabsProps) {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const enabledIndices = items
    .map((item, index) => (item.disabled ? -1 : index))
    .filter((idx) => idx !== -1);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (enabledIndices.length === 0) return;

    const currentEnabledPos = enabledIndices.indexOf(currentIndex);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      const nextPos = (currentEnabledPos + 1) % enabledIndices.length;
      nextIndex = enabledIndices[nextPos];
    } else if (event.key === 'ArrowLeft') {
      const prevPos = (currentEnabledPos - 1 + enabledIndices.length) % enabledIndices.length;
      nextIndex = enabledIndices[prevPos];
    } else if (event.key === 'Home') {
      nextIndex = enabledIndices[0];
    } else if (event.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = items[nextIndex];
      if (target) {
        onChange(target.id);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  if (variant === 'segmented') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={['inline-flex flex-wrap items-center gap-1 p-1 rounded-[10px] max-w-full overflow-x-auto overflow-y-hidden', className]
          .filter(Boolean)
          .join(' ')}
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-default)',
        }}
      >
        {items.map((item, index) => {
          const isActive = item.id === value;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              disabled={item.disabled}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={[
                'inline-flex items-center gap-1.5 rounded-[7px] font-medium transition-default whitespace-nowrap cursor-pointer',
                'disabled:opacity-45 disabled:cursor-not-allowed',
                size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
              ].join(' ')}
              style={{
                background: isActive ? 'var(--bg-surface-1)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                border: isActive ? '1px solid var(--border-default)' : '1px solid transparent',
              }}
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className="px-1.5 py-0.5 text-[10px] font-semibold rounded-[5px]"
                  style={{
                    background: isActive ? 'var(--accent-subtle)' : 'var(--bg-surface-2)',
                    color: isActive ? 'var(--accent)' : 'var(--text-tertiary)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={['flex items-center gap-1 max-w-full overflow-x-auto overflow-y-hidden', className].filter(Boolean).join(' ')}
      style={{ borderBottom: '1px solid var(--border-default)' }}
    >
      {items.map((item, index) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`${baseId}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={[
              'relative inline-flex items-center gap-1.5 font-medium transition-default whitespace-nowrap cursor-pointer border-b-2',
              'disabled:opacity-45 disabled:cursor-not-allowed',
              size === 'sm' ? 'px-2.5 py-2 text-xs' : 'px-3.5 py-2.5 text-[13px]',
            ].join(' ')}
            style={{
              borderColor: isActive ? 'var(--accent)' : 'transparent',
              color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {item.icon && <span aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className="px-1.5 py-0.5 text-[10px] font-semibold rounded-[5px]"
                style={{
                  background: isActive ? 'var(--accent-subtle)' : 'var(--bg-surface-2)',
                  color: isActive ? 'var(--accent)' : 'var(--text-tertiary)',
                }}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  id: string;
  activeValue: string;
  children: React.ReactNode;
  className?: string;
}

export function TabPanel({ id, activeValue, children, className = '' }: TabPanelProps) {
  if (id !== activeValue) return null;
  return (
    <div role="tabpanel" className={className}>
      {children}
    </div>
  );
}
