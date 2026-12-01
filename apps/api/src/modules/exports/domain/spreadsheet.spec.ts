import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

const BOM = String.fromCharCode(0xfeff);
import { amount, date, sanitizeText, text, toCsv, toXlsx } from './spreadsheet';

const sheet = {
  name: 'Transactions',
  headers: ['Date', 'Libellé', 'Montant'],
  rows: [
    [date('2026-03-05'), text('=HYPERLINK("http://x")'), amount('-8000.00')],
    [date('2026-03-06'), text('Vente; "comptoir"'), amount('1250.50')],
    [date(null), text(null), amount(null)],
  ],
  info: [['Généré le', '2026-12-01']] as [string, string][],
};

describe('exports tableur', () => {
  it('neutralise les formules dans le texte, jamais dans les montants', () => {
    expect(sanitizeText('=1+1')).toBe("'=1+1");
    expect(sanitizeText('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeText('-3 jours')).toBe("'-3 jours");
    expect(sanitizeText('Loyer')).toBe('Loyer');
  });

  it('CSV : BOM, « ; », guillemets échappés, montants exacts', () => {
    const csv = toCsv(sheet).toString('utf8');
    expect(csv.startsWith(BOM + 'Date;Libellé;Montant\r\n')).toBe(true);
    expect(csv).toContain(`2026-03-05;"'=HYPERLINK(""http://x"")";-8000.00\r\n`);
    expect(csv).toContain('2026-03-06;"Vente; ""comptoir""";1250.50\r\n');
    expect(csv).toContain(';;\r\n');
  });

  it('XLSX : nombres et dates typés, feuille d’informations', async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await toXlsx(sheet, false)) as unknown as ArrayBuffer);
    const data = workbook.getWorksheet('Transactions');
    expect(data?.getCell('C2').value).toBe(-8000);
    expect(data?.getCell('B2').value).toBe(`'=HYPERLINK("http://x")`);
    expect(data?.getCell('A3').value).toEqual(new Date('2026-03-06T00:00:00Z'));
    expect(workbook.getWorksheet('Infos')?.getCell('B1').value).toBe('2026-12-01');
  });
});
