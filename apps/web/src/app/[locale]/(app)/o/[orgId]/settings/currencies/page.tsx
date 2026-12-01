import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ExchangeRatesPanel } from '@/components/currencies/exchange-rates-panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('settings'))('currenciesTab') };
}

export default function CurrenciesPage() {
  return <ExchangeRatesPanel />;
}
