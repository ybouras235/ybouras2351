'use client';

import { type NotificationPreferenceDto } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';

/** Choix des notifications reçues par email (les types essentiels ne sont pas modifiables). */
export function NotificationPreferences() {
  const t = useTranslations('notifications');
  const errorMessage = useApiErrorMessage();
  const [resource] = useResource<NotificationPreferenceDto[]>('/notifications/preferences');
  // Cases modifiées par l'utilisateur ; sinon, valeur enregistrée.
  const [values, setValues] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  return (
    <Card id="preferences" aria-labelledby="preferences-title">
      <h2 id="preferences-title" className="text-lg font-semibold">
        {t('preferencesTitle')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t('preferencesDescription')}</p>
      {resource.status === 'error' ? (
        <Alert variant="error" className="mt-4">
          {errorMessage(resource.error)}
        </Alert>
      ) : null}
      {resource.status === 'success' ? (
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setSaving(true);
            setFeedback(null);
            apiFetch('/notifications/preferences', {
              method: 'PUT',
              body: {
                preferences: resource.data
                  .filter((p) => p.policy === 'on' || p.policy === 'off')
                  .map((p) => ({ type: p.type, email: values[p.type] ?? p.email })),
              },
            })
              .then(
                () => {
                  setFeedback({ kind: 'success', message: t('preferencesSaved') });
                },
                (e: unknown) => {
                  setFeedback({ kind: 'error', message: errorMessage(e) });
                },
              )
              .finally(() => {
                setSaving(false);
              });
          }}
        >
          <ul className="grid gap-2 sm:grid-cols-2">
            {resource.data.map((p) => {
              const locked = p.policy === 'always' || p.policy === 'never';
              const id = `pref-${p.type}`;
              return (
                <li key={p.type} className="flex items-start gap-2 text-sm">
                  <input
                    id={id}
                    type="checkbox"
                    className="mt-0.5 size-4 accent-primary"
                    checked={values[p.type] ?? p.email}
                    disabled={locked}
                    aria-describedby={locked ? `${id}-hint` : undefined}
                    onChange={(event) => {
                      setValues((current) => ({ ...current, [p.type]: event.target.checked }));
                    }}
                  />
                  <span>
                    <label htmlFor={id}>{t(`types.${p.type}`)}</label>
                    {locked ? (
                      <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
                        {p.policy === 'always' ? t('alwaysEmailed') : t('neverEmailed')}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
          {feedback ? <Alert variant={feedback.kind}>{feedback.message}</Alert> : null}
          <div>
            <Button type="submit" disabled={saving}>
              {t('save')}
            </Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}
