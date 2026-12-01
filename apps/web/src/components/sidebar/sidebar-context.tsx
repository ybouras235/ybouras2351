'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  DESKTOP_QUERY,
  SIDEBAR_COOKIE,
  type SidebarPreference,
  WIDE_QUERY,
} from '@/lib/sidebar-preference';

interface SidebarState {
  /** Préférence mémorisée ; « auto » laisse la largeur d'écran décider (CSS). */
  preference: SidebarPreference;
  /** Écran assez large pour une sidebar fixe (sinon : tiroir). */
  isDesktop: boolean;
  /** Sidebar effectivement compacte (icônes seules) — uniquement sur desktop. */
  isCollapsed: boolean;
  toggle: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

const SidebarContext = createContext<SidebarState | null>(null);

function useMediaQuery(query: string, serverValue: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => {
        media.removeEventListener('change', onChange);
      };
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

const ONE_YEAR = 60 * 60 * 24 * 365;

export function SidebarProvider({
  initialPreference,
  children,
}: {
  initialPreference: SidebarPreference;
  children: ReactNode;
}) {
  const [preference, setPreference] = useState(initialPreference);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop = useMediaQuery(DESKTOP_QUERY, true);
  const isWide = useMediaQuery(WIDE_QUERY, true);
  const isCollapsed =
    isDesktop && (preference === 'collapsed' || (preference === 'auto' && !isWide));

  const toggle = useCallback(() => {
    const next: SidebarPreference = isCollapsed ? 'expanded' : 'collapsed';
    setPreference(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
  }, [isCollapsed]);

  const value = useMemo(
    () => ({ preference, isDesktop, isCollapsed, toggle, mobileOpen, setMobileOpen }),
    [preference, isDesktop, isCollapsed, toggle, mobileOpen],
  );
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarState {
  const context = useContext(SidebarContext);
  if (!context) throw new Error('useSidebar doit être utilisé sous SidebarProvider');
  return context;
}
