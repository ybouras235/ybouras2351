'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string | undefined;
  children: ReactNode;
  className?: string;
}

/**
 * Boîte de dialogue modale native (<dialog>) : focus piégé, fermeture par Échap et rôle dialog
 * fournis par le navigateur ; titre et description reliés pour les lecteurs d'écran.
 */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      className={cn(
        'm-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border bg-surface p-6 text-surface-foreground shadow-xl backdrop:bg-slate-950/40 backdrop:backdrop-blur-[2px]',
        className,
      )}
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      {description ? (
        <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {open ? <div className="mt-5">{children}</div> : null}
    </dialog>
  );
}
