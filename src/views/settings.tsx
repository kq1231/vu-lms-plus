import { InfoIcon } from 'lucide-react';
import { useState } from 'react';
import { browser } from 'wxt/browser';

import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PRESETS, originOf, type LlmProvider } from '@/llm/providers';
import type { LlmConfig } from '@/core/schemas';
import { updateSettings, useSettings } from '@/settings/useSettings';

/** "Anthropic-style" / "OpenAI-style" as the dashboard knows them. */
const PROVIDER_LABEL: Record<LlmProvider, string> = {
  anthropic: 'Anthropic-style',
  openai: 'OpenAI-style',
};

/** Settings: semester start, the LMS dark theme switch and the AI provider. */
export function SettingsView() {
  const settings = useSettings();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Semester, LMS theme and the AI provider." />
      <Card>
        <CardHeader>
          <CardTitle>Semester</CardTitle>
          <CardDescription>First day of the semester.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="semester-start">Semester start date</FieldLabel>
              <Input
                id="semester-start"
                type="date"
                className="max-w-xs"
                value={settings.semesterStart}
                onChange={(event) => void updateSettings({ semesterStart: event.target.value })}
              />
            </Field>
            <Field orientation="horizontal">
              <Switch
                id="lms-dark"
                checked={settings.lmsDark}
                onCheckedChange={(value) => void updateSettings({ lmsDark: value })}
              />
              <FieldLabel htmlFor="lms-dark">Dark theme on the LMS pages</FieldLabel>
            </Field>
            <Field>
              <FieldDescription>
                Applies to every LMS page, the login page included. Nothing on the page is changed
                apart from the colours.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
      <LlmCard initial={settings.llm} />
    </div>
  );
}

function LlmCard({ initial }: { initial: LlmConfig }) {
  const [draft, setDraft] = useState<LlmConfig>(initial);
  const [status, setStatus] = useState<string | null>(null);
  const set = (patch: Partial<LlmConfig>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setStatus(null);
  };

  const save = async (): Promise<void> => {
    // Must run straight from the click: Chrome only grants optional host
    // permissions inside a user gesture.
    const origin = draft.baseUrl ? originOf(draft.baseUrl) : null;
    if (origin) {
      await browser.permissions.request({ origins: [`${origin}/*`] }).catch(() => false);
    }
    try {
      await updateSettings({ llm: draft });
      setStatus('Saved. The AI provider can now be called from the Inbox.');
    } catch {
      setStatus('Could not save: check that the base URL is a full URL (https://…).');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Announcement AI</CardTitle>
        <CardDescription>
          Used only when you click “Process with AI” in the Inbox. Announcement text is sent to this
          provider.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="llm-preset">Start from a preset (optional)</FieldLabel>
            <Select
              value=""
              onValueChange={(value) => {
                const preset = PRESETS.find((p) => p.label === value);
                if (preset) set({ provider: preset.provider, baseUrl: preset.baseUrl, model: preset.model });
              }}
            >
              <SelectTrigger id="llm-preset" className="max-w-sm">
                <SelectValue placeholder="Choose a provider…" />
              </SelectTrigger>
              <SelectContent>
                {PRESETS.map((preset) => (
                  <SelectItem key={preset.label} value={preset.label}>
                    {preset.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="llm-provider">API style</FieldLabel>
            <Select value={draft.provider || 'anthropic'} onValueChange={(value) => set({ provider: value })}>
              <SelectTrigger id="llm-provider" className="max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="anthropic">{PROVIDER_LABEL.anthropic}</SelectItem>
                <SelectItem value="openai">{PROVIDER_LABEL.openai}</SelectItem>
              </SelectContent>
            </Select>
            <FieldDescription>
              Anthropic-style posts to {`{base URL}/v1/messages`}; OpenAI-style to{' '}
              {`{base URL}/chat/completions`}.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="llm-base">Base URL</FieldLabel>
            <Input
              id="llm-base"
              className="max-w-sm"
              placeholder="https://api.z.ai/api/anthropic"
              value={draft.baseUrl}
              onChange={(event) => set({ baseUrl: event.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="llm-model">Model</FieldLabel>
            <Input
              id="llm-model"
              className="max-w-xs"
              placeholder="glm-4.6"
              value={draft.model}
              onChange={(event) => set({ model: event.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="llm-key">API key</FieldLabel>
            <Input
              id="llm-key"
              type="password"
              className="max-w-sm"
              autoComplete="off"
              placeholder="Paste your key"
              value={draft.apiKey}
              onChange={(event) => set({ apiKey: event.target.value })}
            />
            <FieldDescription>
              <InfoIcon className="inline size-3" /> Stored only in this browser's extension storage.
              It is not encrypted and never leaves this computer except to call the provider.
            </FieldDescription>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void save()}>Save AI settings</Button>
            {status ? (
              <Badge variant="secondary" role="status">
                {status}
              </Badge>
            ) : null}
          </div>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
