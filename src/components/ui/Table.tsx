'use client';

import React from 'react';

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  containerClassName?: string;
}

export function Table({
  containerClassName = '',
  className = '',
  children,
  ...props
}: TableProps) {
  return (
    <div
      className={['w-full overflow-x-auto rounded-[12px]', containerClassName]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: 'var(--bg-surface-1)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <table
        className={['w-full border-collapse text-left text-[13px]', className]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {children}
      </table>
    </div>
  );
}

export type TableHeaderProps = React.HTMLAttributes<HTMLTableSectionElement>;

export function TableHeader({ className = '', style, children, ...props }: TableHeaderProps) {
  return (
    <thead
      className={className}
      style={{
        background: 'var(--bg-surface-0)',
        borderBottom: '1px solid var(--border-default)',
        ...style,
      }}
      {...props}
    >
      {children}
    </thead>
  );
}

export type TableBodyProps = React.HTMLAttributes<HTMLTableSectionElement>;

export function TableBody({ className = '', children, ...props }: TableBodyProps) {
  return (
    <tbody className={['divide-y divide-[var(--border-subtle)]', className].join(' ')} {...props}>
      {children}
    </tbody>
  );
}

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  interactive?: boolean;
  selected?: boolean;
}

export function TableRow({
  interactive = false,
  selected = false,
  className = '',
  style,
  children,
  ...props
}: TableRowProps) {
  return (
    <tr
      className={[
        'transition-default',
        interactive ? 'cursor-pointer hover:bg-[var(--bg-surface-2)]' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        background: selected ? 'var(--accent-subtle)' : undefined,
        ...style,
      }}
      {...props}
    >
      {children}
    </tr>
  );
}

export interface TableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'center' | 'right';
}

export function TableHead({
  align = 'left',
  className = '',
  style,
  children,
  ...props
}: TableHeadProps) {
  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <th
      scope="col"
      className={[
        'px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap',
        alignClass,
        className,
      ].join(' ')}
      style={{ color: 'var(--text-tertiary)', ...style }}
      {...props}
    >
      {children}
    </th>
  );
}

export interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'center' | 'right';
}

export function TableCell({
  align = 'left',
  className = '',
  style,
  children,
  ...props
}: TableCellProps) {
  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <td
      className={['px-4 py-3 align-middle', alignClass, className].join(' ')}
      style={{ color: 'var(--text-primary)', ...style }}
      {...props}
    >
      {children}
    </td>
  );
}
