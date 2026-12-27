import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { Button, InputField, SelectField, SlideOverSheet } from '../ui/Primitives.tsx';

export function CreateOrgSheet({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    slug: string;
    acmeEmail: string;
    s3Bucket: string;
    s3Region: string;
    includeStarterNode: boolean;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [acmeEmail, setAcmeEmail] = useState('ops@example.dev');
  const [s3Bucket, setS3Bucket] = useState('');
  const [s3Region, setS3Region] = useState('eu-central-1');
  const [includeStarterNode, setIncludeStarterNode] = useState(true);

  const computedSlug =
    (slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'new-org';

  return (
    <SlideOverSheet
      open={open}
      eyebrow="Organization"
      title="Create organization"
      description="Create an isolated workspace with its own projects, server nodes, domains, secrets vault, and backup settings."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              const finalName = name.trim() || computedSlug;
              onSubmit({
                name: finalName,
                slug: computedSlug,
                acmeEmail: acmeEmail.trim() || `ops@${computedSlug}.dev`,
                s3Bucket: s3Bucket.trim() || `scace-${computedSlug}-backups`,
                s3Region,
                includeStarterNode,
              });
              setName('');
              setSlug('');
              setS3Bucket('');
              onClose();
            }}
          >
            <Building2 className="w-3.5 h-3.5" />
            Create organization
          </Button>
        </>
      }
    >
      <InputField
        label="Organization name"
        placeholder="Acme Cloud Labs"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          if (!slug) {
            setS3Bucket(
              `scace-${e.target.value
                .toLowerCase()
                .replace(/[^a-z0-9-]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'org'}-backups`,
            );
          }
        }}
      />

      <InputField
        label="Organization slug"
        placeholder={computedSlug}
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        helper={`Workspace identifier: ${computedSlug}`}
      />

      <InputField
        label="ACME TLS email"
        type="email"
        placeholder="ops@company.dev"
        value={acmeEmail}
        onChange={(e) => setAcmeEmail(e.target.value)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <InputField
          label="Backup S3 bucket"
          placeholder={`scace-${computedSlug}-backups`}
          value={s3Bucket}
          onChange={(e) => setS3Bucket(e.target.value)}
        />
        <SelectField
          label="Primary region"
          value={s3Region}
          onChange={(e) => setS3Region(e.target.value)}
        >
          <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
          <option value="eu-west-2">eu-west-2 (London)</option>
          <option value="us-east-1">us-east-1 (Virginia)</option>
          <option value="us-west-2">us-west-2 (Oregon)</option>
          <option value="ap-southeast-1">ap-southeast-1 (Singapore)</option>
        </SelectField>
      </div>

      <label className="flex items-start justify-between gap-3 p-4 rounded-[6px] border border-line bg-surface-low/60 cursor-pointer">
        <div>
          <p className="text-xs font-semibold text-ink">Provision starter manager node &amp; default project</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Creates an initial manager node and a blank project so you can deploy services immediately.
          </p>
        </div>
        <input
          type="checkbox"
          checked={includeStarterNode}
          onChange={(e) => setIncludeStarterNode(e.target.checked)}
          className="mt-1 accent-accent w-4 h-4"
        />
      </label>
    </SlideOverSheet>
  );
}
