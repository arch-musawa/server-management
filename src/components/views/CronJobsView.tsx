import React, { useState } from 'react';
import { Play, Pause, Plus, Trash2 } from 'lucide-react';
import type { ScaceState } from '../../types/scace.ts';
import { Button, Card, InputField, SelectField, StatusText } from '../ui/Primitives.tsx';

export function CronJobsView({
  state,
  onRunJob,
  onToggleJob,
  onDeleteJob,
  onCreateJob,
}: {
  state: ScaceState;
  onRunJob: (jobId: string) => void;
  onToggleJob: (jobId: string) => void;
  onDeleteJob: (jobId: string) => void;
  onCreateJob: (name: string, schedule: string, command: string, serviceName: string, nodeName: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(state.cronJobs[0]?.id || '');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState('0 */6 * * *');
  const [command, setCommand] = useState('');
  const [svcName, setSvcName] = useState(state.services[0]?.name || 'api-gateway');
  const [nodeName, setNodeName] = useState(state.nodes[0]?.name || 'fra-hetzner-01');

  const selectedJob = state.cronJobs.find((j) => j.id === selectedId) || state.cronJobs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Scheduled jobs &amp; cron</h1>
          <p className="text-sm text-ink-muted">
            Run recurring maintenance tasks, database snapshots, and worker sweeps inside target containers.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="w-3.5 h-3.5" />
          New cron job
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Active schedules</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">{state.cronJobs.length}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Success rate (7d)</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">99.8%</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Next scheduled run</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">in 22m</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-ink-muted">Last failure</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-ink">None</p>
        </Card>
      </div>

      {showAdd && (
        <Card className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Job name" placeholder="cleanup-temp-uploads" value={name} onChange={(e) => setName(e.target.value)} />
          <InputField label="Cron schedule (UTC)" placeholder="0 */6 * * *" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
          <InputField label="Command" placeholder="node dist/cleanup.js" value={command} onChange={(e) => setCommand(e.target.value)} className="md:col-span-2" />
          <SelectField label="Target service" value={svcName} onChange={(e) => setSvcName(e.target.value)}>
            {state.services.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </SelectField>
          <SelectField label="Node" value={nodeName} onChange={(e) => setNodeName(e.target.value)}>
            {state.nodes.map((n) => (
              <option key={n.id} value={n.name}>{n.name}</option>
            ))}
          </SelectField>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (!name.trim() || !command.trim()) return;
                onCreateJob(name.trim(), schedule, command.trim(), svcName, nodeName);
                setName('');
                setCommand('');
                setShowAdd(false);
              }}
            >
              Create job
            </Button>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-low/50 font-medium text-ink-muted">
                <th className="py-2.5 px-5">Job name</th>
                <th className="py-2.5 px-4">Schedule</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Last run</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {state.cronJobs.map((job) => (
                <tr
                  key={job.id}
                  onClick={() => setSelectedId(job.id)}
                  className={`cursor-pointer hover:bg-surface-low/50 ${
                    selectedJob?.id === job.id ? 'bg-surface-low/60' : ''
                  }`}
                >
                  <td className="py-3 px-5 font-mono font-semibold text-ink">{job.name}</td>
                  <td className="py-3 px-4 font-mono text-secondary">{job.schedule}</td>
                  <td className="py-3 px-4 font-mono text-ink-muted">
                    {job.serviceName} · {job.nodeName}
                  </td>
                  <td className="py-3 px-4 font-mono text-ink-subtle">
                    {job.lastRunLabel} (next {job.nextRunLabel})
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={job.enabled ? job.lastStatus : 'Paused'} />
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap space-x-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(job.id);
                        onRunJob(job.id);
                      }}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Run now
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={job.enabled ? `Pause ${job.name}` : `Resume ${job.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleJob(job.id);
                      }}
                    >
                      {job.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${job.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteJob(job.id);
                      }}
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

      {selectedJob && (
        <div className="rounded-[6px] overflow-hidden border border-line bg-terminal">
          <div className="px-4 py-2.5 bg-terminal-header border-b border-slate-800 flex items-center justify-between text-xs font-mono">
            <span className="text-terminal-ink">Last run output · {selectedJob.name}</span>
            <span className="text-terminal-muted">{selectedJob.command}</span>
          </div>
          <pre className="p-4 text-xs font-mono text-terminal-ink whitespace-pre-wrap leading-relaxed">
            {selectedJob.lastOutput}
          </pre>
        </div>
      )}
    </div>
  );
}
