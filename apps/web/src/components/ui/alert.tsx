import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  error: { icon: CircleAlert, className: 'border-danger/30 bg-danger-soft text-danger' },
  success: { icon: CircleCheck, className: 'border-success/30 bg-success-soft text-success' },
  info: { icon: Info, className: 'border-border bg-accent text-accent-foreground' },
} as const;

/** Message contextuel. Les erreurs sont annoncées aux lecteurs d'écran (role="alert"). */
export function Alert({
  variant = 'info',
  children,
  className,
}: {
  variant?: keyof typeof VARIANTS;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: variantClass } = VARIANTS[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-md border px-3 py-2 text-sm',
        variantClass,
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
