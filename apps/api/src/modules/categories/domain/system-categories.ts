import { type CategoryKind, type Locale, type PnlClass } from '@financepilot/contracts';

export interface SystemCategory {
  key: string;
  kind: CategoryKind;
  pnlClass: PnlClass;
  color: string;
  names: Record<Locale, string>;
}

/**
 * Catégories proposées à chaque organisation (§4.8), pré-classées dans le compte de résultat
 * pour que le résultat brut et le résultat opérationnel soient calculables dès le départ.
 * Le nom est créé dans la langue de l'organisation ; il reste modifiable.
 */
export const SYSTEM_CATEGORIES: readonly SystemCategory[] = [
  // Revenus
  {
    key: 'income.sales',
    kind: 'INCOME',
    pnlClass: 'REVENUE',
    color: '#059669',
    names: { fr: 'Ventes de marchandises', en: 'Sales of goods', ar: 'مبيعات البضائع' },
  },
  {
    key: 'income.services',
    kind: 'INCOME',
    pnlClass: 'REVENUE',
    color: '#0891b2',
    names: { fr: 'Prestations de services', en: 'Services', ar: 'تقديم الخدمات' },
  },
  {
    key: 'income.subsidies',
    kind: 'INCOME',
    pnlClass: 'OTHER',
    color: '#65a30d',
    names: { fr: 'Subventions', en: 'Grants', ar: 'الإعانات' },
  },
  {
    key: 'income.financial',
    kind: 'INCOME',
    pnlClass: 'FINANCIAL',
    color: '#2563eb',
    names: { fr: 'Produits financiers', en: 'Financial income', ar: 'المنتجات المالية' },
  },
  {
    key: 'income.other',
    kind: 'INCOME',
    pnlClass: 'OTHER',
    color: '#475569',
    names: { fr: 'Autres produits', en: 'Other income', ar: 'منتجات أخرى' },
  },
  // Dépenses
  {
    key: 'expense.purchases',
    kind: 'EXPENSE',
    pnlClass: 'COST_OF_SALES',
    color: '#ea580c',
    names: { fr: 'Achats de marchandises', en: 'Purchases of goods', ar: 'مشتريات البضائع' },
  },
  {
    key: 'expense.subcontracting',
    kind: 'EXPENSE',
    pnlClass: 'COST_OF_SALES',
    color: '#ca8a04',
    names: { fr: 'Sous-traitance', en: 'Subcontracting', ar: 'المناولة' },
  },
  {
    key: 'expense.payroll',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#9333ea',
    names: {
      fr: 'Salaires et charges sociales',
      en: 'Payroll and social charges',
      ar: 'الأجور والتكاليف الاجتماعية',
    },
  },
  {
    key: 'expense.rent',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#db2777',
    names: { fr: 'Loyer', en: 'Rent', ar: 'الكراء' },
  },
  {
    key: 'expense.utilities',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#0891b2',
    names: {
      fr: 'Énergie, eau et télécoms',
      en: 'Utilities and telecoms',
      ar: 'الطاقة والماء والاتصالات',
    },
  },
  {
    key: 'expense.travel',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#2563eb',
    names: { fr: 'Transport et déplacements', en: 'Transport and travel', ar: 'النقل والتنقل' },
  },
  {
    key: 'expense.fees',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#475569',
    names: { fr: 'Honoraires', en: 'Professional fees', ar: 'الأتعاب' },
  },
  {
    key: 'expense.marketing',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#dc2626',
    names: {
      fr: 'Marketing et publicité',
      en: 'Marketing and advertising',
      ar: 'التسويق والإشهار',
    },
  },
  {
    key: 'expense.supplies',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#65a30d',
    names: {
      fr: 'Fournitures et logiciels',
      en: 'Supplies and software',
      ar: 'اللوازم والبرمجيات',
    },
  },
  {
    key: 'expense.insurance',
    kind: 'EXPENSE',
    pnlClass: 'OPERATING_EXPENSE',
    color: '#059669',
    names: { fr: 'Assurances', en: 'Insurance', ar: 'التأمينات' },
  },
  {
    key: 'expense.bank_fees',
    kind: 'EXPENSE',
    pnlClass: 'FINANCIAL',
    color: '#ca8a04',
    names: { fr: 'Frais bancaires', en: 'Bank fees', ar: 'المصاريف البنكية' },
  },
  {
    key: 'expense.interest',
    kind: 'EXPENSE',
    pnlClass: 'FINANCIAL',
    color: '#ea580c',
    names: { fr: 'Intérêts d’emprunt', en: 'Loan interest', ar: 'فوائد القروض' },
  },
  {
    key: 'expense.taxes',
    kind: 'EXPENSE',
    pnlClass: 'TAX',
    color: '#dc2626',
    names: { fr: 'Impôts et taxes', en: 'Taxes and duties', ar: 'الضرائب والرسوم' },
  },
  {
    key: 'expense.other',
    kind: 'EXPENSE',
    pnlClass: 'OTHER',
    color: '#475569',
    names: { fr: 'Autres charges', en: 'Other expenses', ar: 'تكاليف أخرى' },
  },
];
