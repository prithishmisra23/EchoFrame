'use client';

import React, { useId } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface BaseFieldProps {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    BaseFieldProps {
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    BaseFieldProps {}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    BaseFieldProps {
  options?: SelectOption[];
}

function FieldWrapper({
  id,
  label,
  required,
  hint,
  error,
  hintId,
  errorId,
  containerClassName = '',
  children,
}: {
  id: string;
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  hintId: string;
  errorId: string;
  containerClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={['space-y-1.5', containerClassName].filter(Boolean).join(' ')}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium"
          style={{ color: 'var(--text-primary)' }}
        >
          {label}
          {required && (
            <span className="ml-0.5" style={{ color: 'var(--status-danger)' }} aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p id={errorId} className="text-[11px] font-medium" style={{ color: 'var(--status-danger)' }}>
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const BASE_CONTROL_CLASSES =
  'w-full rounded-[8px] text-[13px] transition-default focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed';

function getControlStyle(hasError: boolean): React.CSSProperties {
  return {
    background: 'var(--bg-surface-1)',
    color: 'var(--text-primary)',
    border: `1px solid ${hasError ? 'var(--status-danger)' : 'var(--border-strong)'}`,
  };
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      id,
      required,
      containerClassName,
      leftIcon,
      rightElement,
      className = '',
      style,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const fieldId = id || generatedId;
    const hintId = `${fieldId}-hint`;
    const errorId = `${fieldId}-error`;
    const describedBy = error ? errorId : hint ? hintId : undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        required={required}
        hint={hint}
        error={error}
        hintId={hintId}
        errorId={errorId}
        containerClassName={containerClassName}
      >
        <div className="relative flex items-center">
          {leftIcon && (
            <span
              className="pointer-events-none absolute left-3 inline-flex items-center"
              style={{ color: 'var(--text-tertiary)' }}
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={fieldId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={[
              BASE_CONTROL_CLASSES,
              'h-9',
              leftIcon ? 'pl-9' : 'px-3',
              rightElement ? 'pr-9' : 'pr-3',
              'placeholder:text-[var(--text-tertiary)] focus:border-[var(--border-focus)]',
              className,
            ].join(' ')}
            style={{ ...getControlStyle(Boolean(error)), ...style }}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-2 inline-flex items-center">{rightElement}</div>
          )}
        </div>
      </FieldWrapper>
    );
  }
);

Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      hint,
      error,
      id,
      required,
      containerClassName,
      className = '',
      style,
      rows = 3,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const fieldId = id || generatedId;
    const hintId = `${fieldId}-hint`;
    const errorId = `${fieldId}-error`;
    const describedBy = error ? errorId : hint ? hintId : undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        required={required}
        hint={hint}
        error={error}
        hintId={hintId}
        errorId={errorId}
        containerClassName={containerClassName}
      >
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={[
            BASE_CONTROL_CLASSES,
            'px-3 py-2 leading-relaxed placeholder:text-[var(--text-tertiary)] focus:border-[var(--border-focus)]',
            className,
          ].join(' ')}
          style={{ ...getControlStyle(Boolean(error)), ...style }}
          {...props}
        />
      </FieldWrapper>
    );
  }
);

Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      hint,
      error,
      id,
      required,
      containerClassName,
      options,
      children,
      className = '',
      style,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const fieldId = id || generatedId;
    const hintId = `${fieldId}-hint`;
    const errorId = `${fieldId}-error`;
    const describedBy = error ? errorId : hint ? hintId : undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        required={required}
        hint={hint}
        error={error}
        hintId={hintId}
        errorId={errorId}
        containerClassName={containerClassName}
      >
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={[
            BASE_CONTROL_CLASSES,
            'h-9 px-3 min-w-0 truncate overflow-hidden text-ellipsis whitespace-nowrap cursor-pointer focus:border-[var(--border-focus)]',
            className,
          ].join(' ')}
          style={{ ...getControlStyle(Boolean(error)), ...style }}
          {...props}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      </FieldWrapper>
    );
  }
);

Select.displayName = 'Select';
