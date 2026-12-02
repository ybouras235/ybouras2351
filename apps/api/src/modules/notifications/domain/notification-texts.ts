import {
  type Locale,
  type NotificationParams,
  type NotificationType,
} from '@financepilot/contracts';
import { formatMoney, Money } from '@financepilot/money';
import { ROLE_LABELS } from '../../mail/templates';

export interface NotificationText {
  title: string;
  body: string;
}

const intlLocale = (locale: Locale) => (locale === 'ar' ? 'ar-MA' : locale);

// En arabe, chaque valeur insérée (montant, date, nom) est isolée (FSI … PDI) pour garder son
// ordre dans la phrase : « -8 420,50 MAD » ne devient pas « 8 420,50 MAD- ».
const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);
const iso = (locale: Locale, value: string) => (locale === 'ar' ? `${FSI}${value}${PDI}` : value);

const money = (locale: Locale, amount: string, currency: string) =>
  iso(locale, formatMoney(Money.of(amount, currency), intlLocale(locale)));

/** Date métier « AAAA-MM-JJ » (ou instant ISO) affichée sans décalage de fuseau. */
const day = (locale: Locale, value: string) =>
  iso(
    locale,
    new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(value.length === 10 ? `${value}T00:00:00Z` : value),
    ),
  );

const percent = (locale: Locale, ratio: string | null) =>
  ratio === null
    ? '—'
    : new Intl.NumberFormat(intlLocale(locale), { style: 'percent' }).format(Number(ratio));

const role = (locale: Locale, value: string) => ROLE_LABELS[locale][value] ?? value;

type Renderers = {
  [T in NotificationType]: (p: NotificationParams[T], locale: Locale) => NotificationText;
};

const fr: Renderers = {
  INVOICE_OVERDUE: (p, l) => ({
    title: `Facture client en retard${p.reference ? ` : ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'Client non renseigné'} — ${money(l, p.remaining, p.currency)} restant dû, échue depuis ${p.daysPastDue} jour(s) (${day(l, p.dueDate)}).`,
  }),
  BILL_DUE_SOON: (p, l) => ({
    title: `Facture fournisseur bientôt due${p.reference ? ` : ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'Fournisseur non renseigné'} — ${money(l, p.remaining, p.currency)} à payer ${p.daysUntilDue === 0 ? "aujourd'hui" : `dans ${p.daysUntilDue} jour(s)`} (${day(l, p.dueDate)}).`,
  }),
  BUDGET_EXCEEDED: (p, l) => ({
    title: `Budget dépassé : ${p.category}`,
    body: `« ${p.budget} » : ${money(l, p.actual, p.currency)} réalisés pour ${money(l, p.budgeted, p.currency)} budgétés (${percent(l, p.ratio)}), période du ${day(l, p.periodStart)} au ${day(l, p.periodEnd)}.`,
  }),
  BUDGET_WARNING: (p, l) => ({
    title: `Seuil d'alerte budgétaire atteint : ${p.category}`,
    body: `« ${p.budget} » : ${money(l, p.actual, p.currency)} réalisés pour ${money(l, p.budgeted, p.currency)} budgétés (${percent(l, p.ratio)}).`,
  }),
  LOW_CASH: (p, l) => ({
    title: 'Trésorerie prévisionnelle faible',
    body: `Le solde prévu passe à ${money(l, p.minBalance, p.currency)} le ${day(l, p.date)} (scénario central)${p.threshold ? `, sous le seuil de ${money(l, p.threshold, p.currency)}` : ''}.`,
  }),
  INVITATION_RECEIVED: (p, l) => ({
    title: `Invitation à rejoindre ${p.organization}`,
    body: `${p.inviter} vous invite avec le rôle ${role(l, p.role)}. Ouvrez le lien reçu par email pour répondre.`,
  }),
  MEMBER_JOINED: (p, l) => ({
    title: 'Nouveau membre',
    body: `${p.member} a rejoint l'organisation avec le rôle ${role(l, p.role)}.`,
  }),
  ROLE_CHANGED: (p, l) => ({
    title: 'Votre rôle a changé',
    body: `${p.actor} a changé votre rôle : ${role(l, p.previousRole)} → ${role(l, p.role)}.`,
  }),
  MEMBER_REMOVED: (p) => ({
    title: `Accès retiré : ${p.organization}`,
    body: `${p.actor} vous a retiré de l'organisation « ${p.organization} ».`,
  }),
  DATA_EXPORTED: (p) => ({
    title: 'Export complet des données',
    body: `${p.actor} a téléchargé l'export complet des données de l'organisation.`,
  }),
  ORG_DELETION_SCHEDULED: (p, l) => ({
    title: `Suppression programmée : ${p.organization}`,
    body: `${p.actor} a demandé la suppression de l'organisation. Toutes ses données seront effacées définitivement le ${day(l, p.date)}. Un propriétaire peut annuler d'ici là.`,
  }),
  ORG_DELETION_CANCELLED: (p) => ({
    title: `Suppression annulée : ${p.organization}`,
    body: `${p.actor} a annulé la suppression de l'organisation.`,
  }),
};

const en: Renderers = {
  INVOICE_OVERDUE: (p, l) => ({
    title: `Overdue customer invoice${p.reference ? `: ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'No customer'} — ${money(l, p.remaining, p.currency)} outstanding, ${p.daysPastDue} day(s) past due (${day(l, p.dueDate)}).`,
  }),
  BILL_DUE_SOON: (p, l) => ({
    title: `Supplier bill due soon${p.reference ? `: ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'No supplier'} — ${money(l, p.remaining, p.currency)} to pay ${p.daysUntilDue === 0 ? 'today' : `in ${p.daysUntilDue} day(s)`} (${day(l, p.dueDate)}).`,
  }),
  BUDGET_EXCEEDED: (p, l) => ({
    title: `Budget exceeded: ${p.category}`,
    body: `"${p.budget}": ${money(l, p.actual, p.currency)} actual vs ${money(l, p.budgeted, p.currency)} budgeted (${percent(l, p.ratio)}), period ${day(l, p.periodStart)} – ${day(l, p.periodEnd)}.`,
  }),
  BUDGET_WARNING: (p, l) => ({
    title: `Budget alert threshold reached: ${p.category}`,
    body: `"${p.budget}": ${money(l, p.actual, p.currency)} actual vs ${money(l, p.budgeted, p.currency)} budgeted (${percent(l, p.ratio)}).`,
  }),
  LOW_CASH: (p, l) => ({
    title: 'Low forecast cash',
    body: `The forecast balance drops to ${money(l, p.minBalance, p.currency)} on ${day(l, p.date)} (central scenario)${p.threshold ? `, below the ${money(l, p.threshold, p.currency)} threshold` : ''}.`,
  }),
  INVITATION_RECEIVED: (p, l) => ({
    title: `Invitation to join ${p.organization}`,
    body: `${p.inviter} invites you as ${role(l, p.role)}. Open the link sent by email to respond.`,
  }),
  MEMBER_JOINED: (p, l) => ({
    title: 'New member',
    body: `${p.member} joined the organization as ${role(l, p.role)}.`,
  }),
  ROLE_CHANGED: (p, l) => ({
    title: 'Your role changed',
    body: `${p.actor} changed your role: ${role(l, p.previousRole)} → ${role(l, p.role)}.`,
  }),
  MEMBER_REMOVED: (p) => ({
    title: `Access removed: ${p.organization}`,
    body: `${p.actor} removed you from "${p.organization}".`,
  }),
  DATA_EXPORTED: (p) => ({
    title: 'Full data export',
    body: `${p.actor} downloaded the full export of the organization's data.`,
  }),
  ORG_DELETION_SCHEDULED: (p, l) => ({
    title: `Deletion scheduled: ${p.organization}`,
    body: `${p.actor} requested the deletion of the organization. All its data will be permanently erased on ${day(l, p.date)}. An owner can cancel until then.`,
  }),
  ORG_DELETION_CANCELLED: (p) => ({
    title: `Deletion cancelled: ${p.organization}`,
    body: `${p.actor} cancelled the deletion of the organization.`,
  }),
};

const ar: Renderers = {
  INVOICE_OVERDUE: (p, l) => ({
    title: `فاتورة عميل متأخرة${p.reference ? `: ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'عميل غير محدد'} — المتبقي ${money(l, p.remaining, p.currency)}، متأخرة منذ ${p.daysPastDue} يوم (${day(l, p.dueDate)}).`,
  }),
  BILL_DUE_SOON: (p, l) => ({
    title: `فاتورة مورد مستحقة قريبًا${p.reference ? `: ${p.reference}` : ''}`,
    body: `${p.counterparty ?? 'مورد غير محدد'} — ${money(l, p.remaining, p.currency)} للدفع ${p.daysUntilDue === 0 ? 'اليوم' : `خلال ${p.daysUntilDue} يوم`} (${day(l, p.dueDate)}).`,
  }),
  BUDGET_EXCEEDED: (p, l) => ({
    title: `تجاوز الميزانية: ${p.category}`,
    body: `«${p.budget}»: المنجز ${money(l, p.actual, p.currency)} مقابل ${money(l, p.budgeted, p.currency)} في الميزانية (${percent(l, p.ratio)})، الفترة من ${day(l, p.periodStart)} إلى ${day(l, p.periodEnd)}.`,
  }),
  BUDGET_WARNING: (p, l) => ({
    title: `بلوغ عتبة تنبيه الميزانية: ${p.category}`,
    body: `«${p.budget}»: المنجز ${money(l, p.actual, p.currency)} مقابل ${money(l, p.budgeted, p.currency)} في الميزانية (${percent(l, p.ratio)}).`,
  }),
  LOW_CASH: (p, l) => ({
    title: 'خزينة متوقعة منخفضة',
    body: `ينخفض الرصيد المتوقع إلى ${money(l, p.minBalance, p.currency)} في ${day(l, p.date)} (السيناريو المركزي)${p.threshold ? `، تحت عتبة ${money(l, p.threshold, p.currency)}` : ''}.`,
  }),
  INVITATION_RECEIVED: (p, l) => ({
    title: `دعوة للانضمام إلى ${p.organization}`,
    body: `يدعوك ${p.inviter} بدور ${role(l, p.role)}. افتح الرابط المرسل عبر البريد الإلكتروني للرد.`,
  }),
  MEMBER_JOINED: (p, l) => ({
    title: 'عضو جديد',
    body: `انضم ${p.member} إلى المؤسسة بدور ${role(l, p.role)}.`,
  }),
  ROLE_CHANGED: (p, l) => ({
    title: 'تغيّر دورك',
    body: `غيّر ${p.actor} دورك: ${role(l, p.previousRole)} ← ${role(l, p.role)}.`,
  }),
  MEMBER_REMOVED: (p) => ({
    title: `سحب الوصول: ${p.organization}`,
    body: `أزالك ${p.actor} من المؤسسة «${p.organization}».`,
  }),
  DATA_EXPORTED: (p) => ({
    title: 'تصدير كامل للبيانات',
    body: `قام ${p.actor} بتنزيل التصدير الكامل لبيانات المؤسسة.`,
  }),
  ORG_DELETION_SCHEDULED: (p, l) => ({
    title: `حذف مبرمج: ${p.organization}`,
    body: `طلب ${p.actor} حذف المؤسسة. ستُمحى جميع بياناتها نهائيًا في ${day(l, p.date)}. يمكن للمالك الإلغاء قبل ذلك.`,
  }),
  ORG_DELETION_CANCELLED: (p) => ({
    title: `إلغاء الحذف: ${p.organization}`,
    body: `ألغى ${p.actor} حذف المؤسسة.`,
  }),
};

const CATALOGS: Record<Locale, Renderers> = { fr, en, ar };

export function renderNotification<T extends NotificationType>(
  locale: Locale,
  type: T,
  params: NotificationParams[T],
): NotificationText {
  const render = CATALOGS[locale][type] as (
    p: NotificationParams[T],
    l: Locale,
  ) => NotificationText;
  // Noms saisis par les utilisateurs : isolés eux aussi (montants et dates le sont au formatage).
  const isolated = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      NAME_KEYS.has(key) && typeof value === 'string' ? iso(locale, value) : value,
    ]),
  ) as NotificationParams[T];
  return render(isolated, locale);
}

const NAME_KEYS = new Set([
  'reference',
  'counterparty',
  'budget',
  'category',
  'organization',
  'inviter',
  'member',
  'actor',
]);
