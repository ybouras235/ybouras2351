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
  href: `/${string}`;
  icon: LucideIcon;
  /** Sprint de la roadmap (§14 du cahier des charges) qui livre ce module. */
  plannedSprint: number;
}

/** Navigation principale, dans l'ordre du cahier des charges (§6.2). */
export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { key: 'dashboard', href: '/dashboard', icon: LayoutDashboard, plannedSprint: 5 },
  { key: 'transactions', href: '/transactions', icon: ArrowLeftRight, plannedSprint: 3 },
  { key: 'revenues', href: '/revenues', icon: TrendingUp, plannedSprint: 4 },
  { key: 'expenses', href: '/expenses', icon: TrendingDown, plannedSprint: 4 },
  { key: 'customers', href: '/customers', icon: Users, plannedSprint: 4 },
  { key: 'suppliers', href: '/suppliers', icon: Truck, plannedSprint: 4 },
  { key: 'receivables', href: '/receivables', icon: HandCoins, plannedSprint: 7 },
  { key: 'payables', href: '/payables', icon: Receipt, plannedSprint: 7 },
  { key: 'budgets', href: '/budgets', icon: PiggyBank, plannedSprint: 7 },
  { key: 'treasury', href: '/treasury', icon: Landmark, plannedSprint: 8 },
  { key: 'reports', href: '/reports', icon: FileChartColumn, plannedSprint: 8 },
  { key: 'settings', href: '/settings', icon: Settings, plannedSprint: 1 },
];

export function navigationItem(key: SectionKey): NavigationItem {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`Section inconnue : ${key}`);
  return item;
}
