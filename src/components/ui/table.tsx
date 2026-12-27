import * as React from 'react';
import { cn } from '../../lib/utils.ts';

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative w-full overflow-x-auto">
      <table ref={ref} data-slot="table" className={cn('w-full caption-bottom text-xs border-collapse', className)} {...props} />
    </div>
  ),
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <thead ref={ref} data-slot="table-header" className={cn('border-b border-border bg-surface-low/60', className)} {...props} />
  ),
);
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} data-slot="table-body" className={cn('divide-y divide-border/80', className)} {...props} />
  ),
);
TableBody.displayName = 'TableBody';

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr ref={ref} data-slot="table-row" className={cn('hover:bg-surface-low/50 transition-colors', className)} {...props} />
  ),
);
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      data-slot="table-head"
      className={cn('h-9 px-4 text-left align-middle text-[11px] font-medium text-muted-foreground whitespace-nowrap', className)}
      {...props}
    />
  ),
);
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} data-slot="table-cell" className={cn('px-4 py-2.5 align-middle', className)} {...props} />
  ),
);
TableCell.displayName = 'TableCell';

const Progress = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { value?: number; tone?: 'secondary' | 'accent' | 'warning' | 'success' }
>(({ className, value = 0, tone = 'secondary', ...props }, ref) => {
  const clamped = Math.max(0, Math.min(100, value));
  const color =
    tone === 'accent'
      ? 'bg-primary'
      : tone === 'warning'
        ? 'bg-amber-600 dark:bg-amber-500'
        : tone === 'success'
          ? 'bg-emerald-600 dark:bg-emerald-500'
          : 'bg-secondary';
  return (
    <div
      ref={ref}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      data-slot="progress"
      className={cn('relative h-1.5 w-full overflow-hidden rounded-[2px] bg-surface-mid', className)}
      {...props}
    >
      <div className={cn('h-full transition-all duration-300', color)} style={{ width: `${clamped}%` }} />
    </div>
  );
});
Progress.displayName = 'Progress';

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Progress };
