import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { resolveLocale } from '@/i18n/locale';
import { routing } from '@/i18n/routing';
import { directionOf } from '@/lib/direction';
import { ZodLocale } from '@/components/zod-locale';
import '../globals.css';

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('description'),
  };
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const locale = resolveLocale((await params).locale);
  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      // Geist et Geist Mono auto-hébergées (next/font) : la CSP n'autorise que les polices locales.
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body>
        <NextIntlClientProvider>
          <ZodLocale />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
