/** Préférence d'affichage de la sidebar, mémorisée dans un cookie lu au rendu serveur. */
export type SidebarPreference = 'auto' | 'expanded' | 'collapsed';

export const SIDEBAR_COOKIE = 'fp_sidebar';

export function parseSidebarPreference(value: string | undefined): SidebarPreference {
  return value === 'expanded' || value === 'collapsed' ? value : 'auto';
}

/** Largeur à partir de laquelle la sidebar n'est plus un tiroir. */
export const DESKTOP_QUERY = '(min-width: 768px)';
/** Largeur à partir de laquelle le mode « auto » est étendu. */
export const WIDE_QUERY = '(min-width: 1280px)';
