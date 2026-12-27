import React from 'react';
import { HardDriveDownload, Download, RotateCcw, Settings, Trash2 } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, StatusText } from '../ui/Primitives.tsx';

export function BackupsView({
  state,
  onRunSnapshot,
  onRestoreBackup,
  onDeleteBackup,
  onConfigureS3,
  onToast,
}: {
  state: ScaceState;
  onRunSnapshot: (sourceName: string) => void;
  onRestoreBackup: (backupId: string) => void;
  onDeleteBackup: (backupId: string) => void;
  onConfigureS3: () => void;
  onToast: (msg: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Backups &amp; recovery</h1>
          <p className="text-sm text-ink-muted">
            Encrypted point-in-time snapshots streamed to {state.workspace.s3Bucket} ({state.workspace.s3Region}).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onConfigureS3}>
            <Settings className="w-3.5 h-3.5" />
            Configure S3 target
          </Button>
          <Button variant="primary" size="sm" onClick={() => onRunSnapshot('pg-primary')}>
            <HardDriveDownload className="w-3.5 h-3.5" />
            Run snapshot now
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Stored snapshots</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{state.backups.length}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Retention policy</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">
            {state.workspace.s3RetentionDays} days
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">S3 destination</p>
          <p className="text-sm font-mono font-semibold text-secondary pt-1 truncate">
            {state.workspace.s3Bucket}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Checksum integrity</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            100%
          </p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                <th className="py-2.5 px-5">Source volume / DB</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Size</th>
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-4">Created</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {state.backups.map((b) => (
                <tr key={b.id} className="hover:bg-surface-low/40">
                  <td className="py-3 px-5 font-mono font-semibold text-ink">{b.sourceName}</td>
                  <td className="py-3 px-4 text-ink-muted">{b.type}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-ink">{b.sizeLabel}</td>
                  <td className="py-3 px-4 font-mono text-ink-muted">{b.targetBucket}</td>
                  <td className="py-3 px-4 font-mono text-ink-subtle">{b.createdLabel}</td>
                  <td className="py-3 px-4">
                    <StatusText status={b.status} />
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                    <Button variant="secondary" size="sm" onClick={() => onRestoreBackup(b.id)}>
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const manifest = JSON.stringify(
                          {
                            id: b.id,
                            source: b.sourceName,
                            bucket: b.targetBucket,
                            size: b.sizeLabel,
                            type: b.type,
                            status: b.status,
                            created: b.createdLabel,
                          },
                          null,
                          2,
                        );
                        const blob = new Blob([manifest], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${b.sourceName}-${b.id}.manifest.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        onToast(`Downloaded snapshot manifest for ${b.sourceName}`);
                      }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete snapshot ${b.id}`}
                      onClick={() => onDeleteBackup(b.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
