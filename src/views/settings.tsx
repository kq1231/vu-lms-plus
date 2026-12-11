import { InfoIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { updateSettings, useSettings } from '@/settings/useSettings';

/** Settings shell: working semester dates; sync and AI preferences arrive in M3/M6. */
export function SettingsView() {
  const settings = useSettings();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Semester dates and app preferences." />
      <Card>
        <CardHeader>
          <CardTitle>Semester</CardTitle>
          <CardDescription>Anchors week numbering for lecture pacing plans.</CardDescription>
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
              <FieldDescription>First day of the semester (defaults to today).</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="semester-end">Semester end date</FieldLabel>
              <Input
                id="semester-end"
                type="date"
                className="max-w-xs"
                value={settings.semesterEnd}
                onChange={(event) => void updateSettings({ semesterEnd: event.target.value })}
              />
              <FieldDescription>
                Used for the on-track/behind projection; empty means about 18 weeks after start.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
      <Alert>
        <InfoIcon />
        <AlertTitle>More settings arrive with sync and AI</AlertTitle>
        <AlertDescription>
          Sync preferences (M3) and the announcement AI provider (M6) will appear here. The theme
          toggle lives in the sidebar footer and is already persisted.
        </AlertDescription>
      </Alert>
    </div>
  );
}
