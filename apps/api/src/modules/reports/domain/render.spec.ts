import { type ReportDto } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { displayCell, escapeHtml, reportCsv, reportHtml } from './render';

const report: ReportDto = {
  type: 'expensesByCategory',
  title: 'Dépenses par catégorie',
  organization: '<script>alert(1)</script>',
  periodLabel: 'du 1 mars 2026 au 31 mars 2026',
  currency: 'MAD',
  generatedAt: '1 déc. 2026, 10:00',
  sections: [
    {
      title: 'Dépenses',
      columns: ['Catégorie', 'Montant', 'Part'],
      rows: [
        [
          { kind: 'text', value: '=cmd' },
          { kind: 'amount', value: '1234.50' },
          { kind: 'ratio', value: '0.2500' },
        ],
      ],
      total: [
        { kind: 'text', value: 'Total' },
        { kind: 'amount', value: '1234.50' },
        { kind: 'ratio', value: null },
      ],
    },
  ],
  notes: ['Base engagement'],
};

describe('rendu des rapports', () => {
  it('échappe tout le texte du HTML (aucune injection dans le PDF)', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    const html = reportHtml(report, 'fr');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(reportHtml(report, 'ar')).toContain('dir="rtl"');
  });

  it('formate montants et pourcentages selon la langue', () => {
    expect(displayCell({ kind: 'amount', value: '1234.50' }, 'MAD', 'fr').replace(/\s/g, ' ')).toBe(
      '1 234,50 MAD',
    );
    expect(displayCell({ kind: 'ratio', value: '0.2500' }, 'MAD', 'en')).toBe('25%');
    expect(displayCell({ kind: 'amount', value: null }, 'MAD', 'fr')).toBe('—');
  });

  it('CSV : en-tête du rapport, sections, total, formules neutralisées', () => {
    const csv = reportCsv(report).toString('utf8');
    expect(csv).toContain('Dépenses par catégorie\r\n');
    expect(csv).toContain("'=cmd;1234.50;0.2500\r\n");
    expect(csv).toContain('Total;1234.50;\r\n');
  });
});
