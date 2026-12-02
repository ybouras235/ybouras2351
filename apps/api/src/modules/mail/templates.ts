import { type Locale } from '@financepilot/contracts';

export type MailTemplate =
  | 'email-verification'
  | 'account-exists'
  | 'password-reset'
  | 'password-changed'
  | 'invitation'
  | 'notifications';

export interface MailParams {
  'email-verification': { fullName: string; link: string };
  'account-exists': { link: string };
  'password-reset': { link: string };
  'password-changed': { fullName: string };
  invitation: { organizationName: string; inviterName: string; roleLabel: string; link: string };
  /** Notifications déjà rendues dans la langue du destinataire (voir NotificationsService). */
  notifications: {
    fullName: string;
    organizationName: string | null;
    items: { title: string; body: string; link: string | null }[];
    settingsLink: string;
  };
}

const items = (list: MailParams['notifications']['items']) =>
  list.map((i) => `• ${i.title}\n  ${i.body}${i.link ? `\n  ${i.link}` : ''}`).join('\n\n');

export interface RenderedMail {
  subject: string;
  text: string;
}

type Catalog = { [T in MailTemplate]: (params: MailParams[T]) => RenderedMail };

const SIGNATURE = {
  fr: "L'équipe FinancePilot",
  en: 'The FinancePilot team',
  ar: 'فريق FinancePilot',
};

const fr: Catalog = {
  'email-verification': ({ fullName, link }) => ({
    subject: 'Confirmez votre adresse email',
    text: `Bonjour ${fullName},\n\nConfirmez votre adresse email pour activer votre compte FinancePilot :\n${link}\n\nCe lien expire dans 24 heures. Si vous n'êtes pas à l'origine de cette inscription, ignorez ce message.`,
  }),
  'account-exists': ({ link }) => ({
    subject: 'Tentative d’inscription avec votre adresse',
    text: `Bonjour,\n\nUne inscription a été tentée avec votre adresse, mais un compte FinancePilot existe déjà.\nSi vous avez oublié votre mot de passe, réinitialisez-le ici :\n${link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
  }),
  'password-reset': ({ link }) => ({
    subject: 'Réinitialisation de votre mot de passe',
    text: `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien :\n${link}\n\nCe lien expire dans 1 heure et ne peut servir qu'une fois. Si vous n'avez rien demandé, ignorez ce message : votre mot de passe reste inchangé.`,
  }),
  'password-changed': ({ fullName }) => ({
    subject: 'Votre mot de passe a été modifié',
    text: `Bonjour ${fullName},\n\nLe mot de passe de votre compte FinancePilot vient d'être modifié et toutes vos sessions ont été déconnectées.\nSi vous n'êtes pas à l'origine de ce changement, contactez immédiatement votre administrateur.`,
  }),
  invitation: ({ organizationName, inviterName, roleLabel, link }) => ({
    subject: `Invitation à rejoindre ${organizationName} sur FinancePilot`,
    text: `Bonjour,\n\n${inviterName} vous invite à rejoindre « ${organizationName} » sur FinancePilot avec le rôle ${roleLabel}.\nPour accepter ou refuser l'invitation :\n${link}\n\nCette invitation expire dans 7 jours.`,
  }),
  notifications: ({ fullName, organizationName, items: list, settingsLink }) => ({
    subject:
      list.length === 1
        ? (list[0]?.title ?? 'Notification')
        : `${list.length} nouvelles notifications${organizationName ? ` — ${organizationName}` : ''}`,
    text: `Bonjour ${fullName},\n\n${items(list)}\n\nPour choisir les notifications reçues par email :\n${settingsLink}`,
  }),
};

const en: Catalog = {
  'email-verification': ({ fullName, link }) => ({
    subject: 'Confirm your email address',
    text: `Hello ${fullName},\n\nConfirm your email address to activate your FinancePilot account:\n${link}\n\nThis link expires in 24 hours. If you did not sign up, ignore this message.`,
  }),
  'account-exists': ({ link }) => ({
    subject: 'Sign-up attempt with your address',
    text: `Hello,\n\nSomeone tried to sign up with your address, but a FinancePilot account already exists.\nIf you forgot your password, reset it here:\n${link}\n\nIf this wasn't you, ignore this message.`,
  }),
  'password-reset': ({ link }) => ({
    subject: 'Reset your password',
    text: `Hello,\n\nTo choose a new password, open this link:\n${link}\n\nThis link expires in 1 hour and can only be used once. If you didn't request it, ignore this message: your password stays unchanged.`,
  }),
  'password-changed': ({ fullName }) => ({
    subject: 'Your password was changed',
    text: `Hello ${fullName},\n\nYour FinancePilot password was just changed and all your sessions were signed out.\nIf you didn't make this change, contact your administrator immediately.`,
  }),
  invitation: ({ organizationName, inviterName, roleLabel, link }) => ({
    subject: `Invitation to join ${organizationName} on FinancePilot`,
    text: `Hello,\n\n${inviterName} invites you to join "${organizationName}" on FinancePilot as ${roleLabel}.\nTo accept or decline the invitation:\n${link}\n\nThis invitation expires in 7 days.`,
  }),
  notifications: ({ fullName, organizationName, items: list, settingsLink }) => ({
    subject:
      list.length === 1
        ? (list[0]?.title ?? 'Notification')
        : `${list.length} new notifications${organizationName ? ` — ${organizationName}` : ''}`,
    text: `Hello ${fullName},\n\n${items(list)}\n\nTo choose which notifications you receive by email:\n${settingsLink}`,
  }),
};

const ar: Catalog = {
  'email-verification': ({ fullName, link }) => ({
    subject: 'أكّد عنوان بريدك الإلكتروني',
    text: `مرحبًا ${fullName}،\n\nأكّد عنوان بريدك الإلكتروني لتفعيل حسابك في FinancePilot:\n${link}\n\nتنتهي صلاحية هذا الرابط خلال 24 ساعة. إذا لم تقم بالتسجيل، تجاهل هذه الرسالة.`,
  }),
  'account-exists': ({ link }) => ({
    subject: 'محاولة تسجيل باستعمال عنوانك',
    text: `مرحبًا،\n\nتمت محاولة التسجيل باستعمال عنوانك، لكن لديك حساب FinancePilot بالفعل.\nإذا نسيت كلمة المرور، يمكنك إعادة تعيينها هنا:\n${link}\n\nإذا لم تكن أنت من قام بذلك، تجاهل هذه الرسالة.`,
  }),
  'password-reset': ({ link }) => ({
    subject: 'إعادة تعيين كلمة المرور',
    text: `مرحبًا،\n\nلاختيار كلمة مرور جديدة، افتح هذا الرابط:\n${link}\n\nتنتهي صلاحية هذا الرابط خلال ساعة واحدة ولا يمكن استعماله إلا مرة واحدة. إذا لم تطلب ذلك، تجاهل هذه الرسالة.`,
  }),
  'password-changed': ({ fullName }) => ({
    subject: 'تم تغيير كلمة المرور',
    text: `مرحبًا ${fullName}،\n\nتم للتو تغيير كلمة مرور حسابك في FinancePilot وتم تسجيل خروجك من جميع الجلسات.\nإذا لم تقم بهذا التغيير، اتصل بمسؤولك فورًا.`,
  }),
  invitation: ({ organizationName, inviterName, roleLabel, link }) => ({
    subject: `دعوة للانضمام إلى ${organizationName} على FinancePilot`,
    text: `مرحبًا،\n\nيدعوك ${inviterName} للانضمام إلى «${organizationName}» على FinancePilot بدور ${roleLabel}.\nلقبول الدعوة أو رفضها:\n${link}\n\nتنتهي صلاحية هذه الدعوة خلال 7 أيام.`,
  }),
  notifications: ({ fullName, organizationName, items: list, settingsLink }) => ({
    subject:
      list.length === 1
        ? (list[0]?.title ?? 'إشعار')
        : `${list.length} إشعارات جديدة${organizationName ? ` — ${organizationName}` : ''}`,
    text: `مرحبًا ${fullName}،\n\n${items(list)}\n\nلاختيار الإشعارات التي تصلك عبر البريد الإلكتروني:\n${settingsLink}`,
  }),
};

const CATALOGS: Record<Locale, Catalog> = { fr, en, ar };

export const ROLE_LABELS: Record<Locale, Record<string, string>> = {
  fr: {
    OWNER: 'Propriétaire',
    ADMIN: 'Administrateur',
    FINANCE_MANAGER: 'Responsable financier',
    ACCOUNTANT: 'Comptable',
    ANALYST: 'Analyste',
    VIEWER: 'Lecteur',
  },
  en: {
    OWNER: 'Owner',
    ADMIN: 'Admin',
    FINANCE_MANAGER: 'Finance manager',
    ACCOUNTANT: 'Accountant',
    ANALYST: 'Analyst',
    VIEWER: 'Viewer',
  },
  ar: {
    OWNER: 'المالك',
    ADMIN: 'المسؤول',
    FINANCE_MANAGER: 'المسؤول المالي',
    ACCOUNTANT: 'المحاسب',
    ANALYST: 'المحلل',
    VIEWER: 'القارئ',
  },
};

export function renderMail<T extends MailTemplate>(
  template: T,
  locale: Locale,
  params: MailParams[T],
): RenderedMail {
  const rendered = (CATALOGS[locale][template] as (p: MailParams[T]) => RenderedMail)(params);
  return { subject: rendered.subject, text: `${rendered.text}\n\n— ${SIGNATURE[locale]}` };
}
