'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useRef } from 'react';
import { Button, type ButtonProps } from './button';

/**
 * Bouton d'action destructive avec confirmation dans une boîte de dialogue modale native
 * (focus piégé, fermeture par Échap, rôle dialog fournis par le navigateur).
 */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  ...buttonProps
}: Omit<ButtonProps, 'onClick'> & {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('common');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <Button
        {...buttonProps}
        onClick={() => {
          dialogRef.current?.showModal();
        }}
      >
        {children}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border bg-surface p-6 text-surface-foreground shadow-lg backdrop:bg-black/40"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button
            variant="outline"
            autoFocus
            onClick={() => {
              dialogRef.current?.close();
            }}
          >
            {t('cancel')}
          </Button>
          <Button
            className="bg-danger text-white hover:bg-danger/90"
            onClick={() => {
              dialogRef.current?.close();
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
