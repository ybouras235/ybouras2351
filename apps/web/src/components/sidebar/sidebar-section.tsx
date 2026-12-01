import type { ReactNode } from 'react';

/** Bloc de la sidebar avec un titre ; en mode compact, le titre devient un simple séparateur. */
export function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h2 className="fp-sidebar-label fp-sidebar-expanded-only mb-2 px-4 text-[0.6875rem] font-semibold uppercase tracking-wider text-sidebar-muted">
        {title}
      </h2>
      <div aria-hidden="true" className="fp-sidebar-collapsed-only mx-3 mb-3 h-px bg-white/10" />
      {children}
    </section>
  );
}
