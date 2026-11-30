import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

/** Liens et hooks de navigation qui conservent la langue courante dans l'URL. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
