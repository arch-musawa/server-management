import React, { useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, XCircle, Loader2, Info } from 'lucide-react';
import { Button as ShadcnButton, type ButtonProps } from './button.tsx';
import { Card as ShadcnCard } from './card.tsx';
import { Input, Label } from './input.tsx';
import { Progress } from './table.tsx';
import { cn } from '../../lib/utils.ts';

export function Button({ className, ...props }: ButtonProps) {
  return <ShadcnButton className={className} {...props} />;
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <ShadcnCard className={className}>{children}</ShadcnCard>;
}

export function StatusText({ status }: { status: string }) {
  const lower = status.toLowerCase();
  if (
    lower.includes('ready') ||
    lower.includes('healthy') ||
    lower.includes('online') ||
    lower.includes('succeeded') ||
    lower.includes('verified') ||
    lower.includes('200') ||
    lower.includes('valid') ||
    lower.includes('active') ||
    lower.includes('connected')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  if (
    lower.includes('build') ||
    lower.includes('running') ||
    lower.includes('upload') ||
    lower.includes('restor') ||
    lower.includes('provis') ||
    lower.includes('sync')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
        {status}
      </span>
    );
  }
  if (lower.includes('fail') || lower.includes('502') || lower.includes('error') || lower.includes('paused')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  if (lower.includes('warn') || lower.includes('degrad') || lower.includes('301') || lower.includes('not connected')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground whitespace-nowrap">
      <Info className="w-3.5 h-3.5 shrink-0" />
      {status}
    </span>
  );
}

export function InputField({
  label,
  helper,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  helper?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="block">{label}</Label>
      <Input {...props} />
      {helper && <span className="block text-[11px] text-ink-subtle">{helper}</span>}
    </div>
  );
}

export function SelectField({
  label,
  helper,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  helper?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="block">{label}</Label>
      <select
        {...props}
        className="flex h-9 w-full rounded-[5px] border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-secondary"
      >
        {children}
      </select>
      {helper && <span className="block text-[11px] text-ink-subtle">{helper}</span>}
    </div>
  );
}

export function ProgressBar({
  pct,
  tone = 'secondary',
}: {
  pct: number;
  tone?: 'secondary' | 'accent' | 'warning' | 'success';
}) {
  return <Progress value={pct} tone={tone} />;
}

export function SlideOverSheet({
  open,
  eyebrow,
  title,
  description,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  eyebrow: string;
  title: string;
  description?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-slot="sheet-content"
        className="relative z-10 w-full max-w-[540px] h-full bg-card border-l border-border flex flex-col shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-border">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground mb-1">{eyebrow}</p>
            <h2 className="text-base font-semibold text-foreground tracking-tight">{title}</h2>
            {description && (
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close panel"
            className="p-1.5 rounded-[4px] border border-border text-muted-foreground hover:text-foreground hover:bg-surface-low cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">{children}</div>
        {footer && (
          <div className="px-6 py-3.5 border-t border-border bg-surface-low/60 flex items-center justify-between gap-3">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="alertdialog"
        aria-modal="true"
        data-slot="dialog-content"
        className="relative z-10 w-full max-w-md bg-card border border-border rounded-[6px] p-5 shadow-2xl space-y-4"
      >
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">{message}</p>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'destructive' : 'default'}
            size="sm"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-border rounded-[6px] px-6 py-12 text-center space-y-2 bg-card">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: { id: string; message: string; tone?: 'default' | 'success' | 'error' }[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[5px] bg-terminal text-terminal-ink border border-border shadow-xl text-xs"
        >
          <span className="flex items-center gap-2 min-w-0">
            {t.tone === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="truncate">{t.message}</span>
          </span>
          <button
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="text-terminal-muted hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
