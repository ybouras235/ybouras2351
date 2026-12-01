'use client';

import { type CategoryDto, type CategoryKind, Permission } from '@financepilot/contracts';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { CategoryFormDialog } from './category-form-dialog';

type Editing = { kind: CategoryKind; category?: CategoryDto } | null;

export function CategoriesPanel() {
  const t = useTranslations('categories');
  const tPnl = useTranslations('pnlClasses');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.CATEGORIES_WRITE);
  const path = `/orgs/${organization.id}/categories`;
  const [categories, reload] = useResource<CategoryDto[]>(path);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const act = async (action: () => Promise<unknown>, success: string) => {
    setFeedback(null);
    try {
      await action();
      setFeedback({ kind: 'success', message: success });
      reload();
    } catch (error) {
      setFeedback({ kind: 'error', message: errorMessage(error) });
    }
  };

  if (categories.status === 'loading') return <p role="status">{t('loading')}</p>;
  if (categories.status === 'error')
    return <Alert variant="error">{errorMessage(categories.error)}</Alert>;
  const all = categories.data;
  // Tri alphabétique selon la langue (« Énergie » avant « Fournitures »), parents puis enfants.
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const byName = (a: CategoryDto, b: CategoryDto) => collator.compare(a.name, b.name);
  const visible = all
    .filter((c) => c.parentId === null)
    .sort(byName)
    .flatMap((root) => [root, ...all.filter((c) => c.parentId === root.id).sort(byName)])
    .filter((c) => showArchived || !c.archived);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">{t('intro')}</p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={showArchived}
            onChange={(event) => {
              setShowArchived(event.target.checked);
            }}
          />
          {t('showArchived')}
        </label>
      </div>
      {feedback ? <Alert variant={feedback.kind}>{feedback.message}</Alert> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {(['INCOME', 'EXPENSE'] as const).map((kind) => (
          <Card key={kind} className="p-0" aria-labelledby={`categories-${kind}`}>
            <div className="flex items-center justify-between gap-3 p-6 pb-3">
              <h2 id={`categories-${kind}`} className="text-lg font-semibold">
                {t(kind === 'INCOME' ? 'income' : 'expense')}
              </h2>
              {canWrite ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing({ kind });
                  }}
                >
                  <Plus aria-hidden="true" />
                  {t('add')}
                </Button>
              ) : null}
            </div>
            <ul className="divide-y border-t" aria-labelledby={`categories-${kind}`}>
              {visible
                .filter((c) => c.kind === kind)
                .map((category) => (
                  <li
                    key={category.id}
                    data-testid={`category-${category.name}`}
                    className={cn(
                      'flex flex-wrap items-center gap-x-3 gap-y-1 px-6 py-2.5 text-sm',
                      category.parentId && 'ps-12',
                      category.archived && 'text-muted-foreground',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="min-w-0 flex-1 font-medium">
                      <bdi>{category.name}</bdi>
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                      {tPnl(category.pnlClass)}
                    </span>
                    {category.isSystem ? (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
                        {t('system')}
                      </span>
                    ) : null}
                    {category.archived ? (
                      <span className="rounded-full border px-2 py-0.5 text-xs">
                        {t('archived')}
                      </span>
                    ) : null}
                    {canWrite ? (
                      <span className="flex items-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t('editLabel', { name: category.name })}
                          onClick={() => {
                            setEditing({ kind, category });
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t(category.archived ? 'restoreLabel' : 'archiveLabel', {
                            name: category.name,
                          })}
                          onClick={() => {
                            void act(
                              () =>
                                apiFetch(`${path}/${category.id}`, {
                                  method: 'PATCH',
                                  body: { archived: !category.archived },
                                }),
                              t(category.archived ? 'restored' : 'archivedDone'),
                            );
                          }}
                        >
                          {category.archived ? (
                            <ArchiveRestore aria-hidden="true" />
                          ) : (
                            <Archive aria-hidden="true" />
                          )}
                        </Button>
                        {!category.isSystem ? (
                          <ConfirmButton
                            variant="ghost"
                            size="sm"
                            title={t('deleteTitle')}
                            description={t('deleteDescription', { name: category.name })}
                            confirmLabel={t('delete')}
                            onConfirm={() => {
                              void act(
                                () => apiFetch(`${path}/${category.id}`, { method: 'DELETE' }),
                                t('deleted'),
                              );
                            }}
                          >
                            {t('delete')}
                          </ConfirmButton>
                        ) : null}
                      </span>
                    ) : null}
                  </li>
                ))}
            </ul>
          </Card>
        ))}
      </div>

      <CategoryFormDialog
        organizationId={organization.id}
        kind={editing?.kind ?? 'EXPENSE'}
        category={editing?.category}
        categories={all}
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        onSaved={() => {
          setFeedback({ kind: 'success', message: t('saved') });
          reload();
        }}
      />
    </div>
  );
}
