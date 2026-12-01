import { Permission } from '@financepilot/contracts';
import {
  ArrowLeftRight,
  FileChartColumn,
  HandCoins,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  PiggyBank,
  Receipt,
  Settings,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';

export type SectionKey =
  | 'dashboard'
  | 'transactions'
  | 'revenues'
  | 'expenses'
  | 'customers'
  | 'suppliers'
  | 'receivables'
  | 'payables'
  | 'budgets'
  | 'treasury'
  | 'reports'
  | 'settings';

export interface NavigationItem {
  key: SectionKey;
  /** Chemin relatif à l'organisation : l'URL réelle est /o/{orgId}{href}. */
  href: `/${string}`;
  icon: LucideIcon;
  /** Permission requise pour afficher l'entrée (l'API reste seule juge de l'accès). */
  permission: Permission;
  /** Sprint de la roadmap (§14 du cahier des charges) qui livre ce module. */
  plannedSprint: number;
}

/**
 * Configuration unique de la navigation : toute la sidebar (et les pages provisoires) en dépend.
 * Ordre du cahier des charges (§6.2).
 */
export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  {
    key: 'dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    permission: Permission.REPORTS_READ,
    plannedSprint: 5,
  },
  {
    key: 'transactions',
    href: '/transactions',
    icon: ArrowLeftRight,
    permission: Permission.TRANSACTIONS_READ,
    plannedSprint: 3,
  },
  {
    key: 'revenues',
    href: '/revenues',
    icon: TrendingUp,
    permission: Permission.DOCUMENTS_READ,
    plannedSprint: 4,
  },
  {
    key: 'expenses',
    href: '/expenses',
    icon: TrendingDown,
    permission: Permission.DOCUMENTS_READ,
    plannedSprint: 4,
  },
  {
    key: 'customers',
    href: '/customers',
    icon: Users,
    permission: Permission.COUNTERPARTIES_READ,
    plannedSprint: 4,
  },
  {
    key: 'suppliers',
    href: '/suppliers',
    icon: Truck,
    permission: Permission.COUNTERPARTIES_READ,
    plannedSprint: 4,
  },
  {
    key: 'receivables',
    href: '/receivables',
    icon: HandCoins,
    permission: Permission.DOCUMENTS_READ,
    plannedSprint: 7,
  },
  {
    key: 'payables',
    href: '/payables',
    icon: Receipt,
    permission: Permission.DOCUMENTS_READ,
    plannedSprint: 7,
  },
  {
    key: 'budgets',
    href: '/budgets',
    icon: PiggyBank,
    permission: Permission.BUDGETS_READ,
    plannedSprint: 7,
  },
  {
    key: 'treasury',
    href: '/treasury',
    icon: Landmark,
    permission: Permission.ACCOUNTS_READ,
    plannedSprint: 8,
  },
  {
    key: 'reports',
    href: '/reports',
    icon: FileChartColumn,
    permission: Permission.REPORTS_READ,
    plannedSprint: 8,
  },
  {
    key: 'settings',
    href: '/settings',
    icon: Settings,
    permission: Permission.ORG_READ,
    plannedSprint: 1,
  },
];

/** Entrées de la partie inférieure de la sidebar. */
const FOOTER_KEYS: readonly SectionKey[] = ['settings'];

export const MAIN_NAVIGATION = NAVIGATION_ITEMS.filter((item) => !FOOTER_KEYS.includes(item.key));
export const FOOTER_NAVIGATION = NAVIGATION_ITEMS.filter((item) => FOOTER_KEYS.includes(item.key));

export function navigationItem(key: SectionKey): NavigationItem {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`Section inconnue : ${key}`);
  return item;
}

/** Une entrée est active sur sa page et sur ses sous-pages (ex. /settings/members). */
export function isActivePath(pathname: string, target: string): boolean {
  return pathname === target || pathname.startsWith(`${target}/`);
}

/** Pastilles des espaces de travail : couleur stable, dérivée de l'identifiant. */
const WORKSPACE_COLORS = [
  '#60a5fa',
  '#a78bfa',
  '#34d399',
  '#f472b6',
  '#fbbf24',
  '#22d3ee',
] as const;

export function workspaceColor(organizationId: string): string {
  let hash = 0;
  for (const char of organizationId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return WORKSPACE_COLORS[hash % WORKSPACE_COLORS.length] ?? WORKSPACE_COLORS[0];
}
