'use client';

import { Permission } from '@financepilot/contracts';
import { Download } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useCan, useOrganization } from '../session-context';

type Feedback = { kind: 'success' | 'error'; message: string } | null;

/** Paramètres « Données » : export complet et suppression de l'organisation (CDC §9). */
export function OrganizationDataPanel() {
  const t = useTranslations('organizationData');
  const format = useFormatter();
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canExport = useCan(Permission.ORG_EXPORT);
  const canDelete = useCan(Permission.ORG_DELETE);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = organization.tradeName ?? organization.legalName;
  const base = `/orgs/${organization.id}`;
  const scheduledFor = organization.deletionScheduledFor
    ? format.dateTime(new Date(organization.deletionScheduledFor), { dateStyle: 'long' })
    : null;

  const cancelDeletion = () => {
    setBusy(true);
    setFeedback(null);
    apiFetch(`${base}/deletion`, { method: 'DELETE' })
      .then(
        () => {
          setFeedback({ kind: 'success', message: t('cancelled') });
          router.refresh();
        },
        (e: unknown) => {
          setFeedback({ kind: 'error', message: errorMessage(e) });
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <div className="flex flex-col gap-6">
      {feedback ? <Alert variant={feedback.kind}>{feedback.message}</Alert> : null}

      {canExport ? (
        <Card aria-labelledby="export-title">
          <h2 id="export-title" className="text-lg font-semibold">
            {t('exportTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('exportDescription')}</p>
          {/* Téléchargement direct (GET, même origine) : le navigateur gère le fichier. */}
          <a
            href={`/api/v1${base}/data-export`}
            download
            className={buttonVariants({ variant: 'outline', className: 'mt-4' })}
            data-testid="data-export"
          >
            <Download aria-hidden="true" />
            {t('exportButton')}
          </a>
        </Card>
      ) : null}

      <Card aria-labelledby="delete-title" className="border-danger/40">
        <h2 id="delete-title" className="text-lg font-semibold text-danger">
          {t('deleteTitle')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('deleteDescription')}</p>
        {scheduledFor ? (
          <div className="mt-4 flex flex-col gap-3">
            <Alert variant="error">{t('scheduled', { date: scheduledFor })}</Alert>
            {canDelete ? (
              <div>
                <Button variant="outline" disabled={busy} onClick={cancelDeletion}>
                  {t('cancelButton')}
                </Button>
              </div>
            ) : null}
          </div>
        ) : canDelete ? (
          <Button
            variant="destructive"
            className="mt-4"
            onClick={() => {
              setDialogError(null);
              setDialogOpen(true);
            }}
          >
            {t('deleteButton')}
          </Button>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">{t('ownerOnly')}</p>
        )}
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
        }}
        title={t('dialogTitle')}
        description={t('dialogDescription')}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const field = (key: string) => {
              const value = data.get(key);
              return typeof value === 'string' ? value : '';
            };
            setBusy(true);
            setDialogError(null);
            apiFetch(`${base}/deletion`, {
              method: 'POST',
              body: {
                confirmName: field('confirmName'),
                password: field('password'),
              },
            })
              .then(
                () => {
                  setDialogOpen(false);
                  router.refresh();
                },
                (e: unknown) => {
                  setDialogError(errorMessage(e));
                },
              )
              .finally(() => {
                setBusy(false);
              });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-name" className="text-sm font-medium">
              {t('confirmNameLabel', { name })}
            </label>
            <Input id="confirm-name" name="confirmName" autoComplete="off" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-password" className="text-sm font-medium">
              {t('passwordLabel')}
            </label>
            <Input
              id="confirm-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {dialogError ? <Alert variant="error">{dialogError}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDialogOpen(false);
              }}
            >
              {/* Libellé commun « Annuler » */}
              <CancelLabel />
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {t('confirmButton')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function CancelLabel() {
  return useTranslations('common')('cancel');
}
