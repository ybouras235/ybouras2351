import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

const BOM = String.fromCharCode(0xfeff);
import { decodeText, detectFormat, FileReadError, readCsv, readXlsx } from './read-file';

describe('readCsv', () => {
  it('détecte le séparateur « ; », ignore les lignes vides et garde les numéros de ligne', () => {
    const table = readCsv(
      Buffer.from(
        BOM +
          'Date;Libellé;Montant\n\n05/03/2026;Loyer mars;-8 000,00\n06/03/2026;"Vente; comptoir";1 250,50\n',
      ),
      100,
    );
    expect(table.headers).toEqual(['Date', 'Libellé', 'Montant']);
    expect(table.rows).toEqual([
      { rowNumber: 3, cells: ['05/03/2026', 'Loyer mars', '-8 000,00'] },
      { rowNumber: 4, cells: ['06/03/2026', 'Vente; comptoir', '1 250,50'] },
    ]);
  });

  it('décode un fichier Windows-1252 (export bancaire)', () => {
    const latin1 = Buffer.from([0x4c, 0x69, 0x62, 0x65, 0x6c, 0x6c, 0xe9]); // « Libellé »
    expect(decodeText(latin1)).toBe('Libellé');
  });

  it('refuse un fichier vide, sans données ou trop long', () => {
    expect(() => readCsv(Buffer.from('\n\n'), 10)).toThrow(FileReadError);
    expect(() => readCsv(Buffer.from('Date;Montant\n'), 10)).toThrow(/que des en-têtes/);
    expect(() => readCsv(Buffer.from('a\n1\n2\n3\n'), 2)).toThrow(/Plus de 2 lignes/);
  });
});

describe('readXlsx', () => {
  it('lit la première feuille : dates en AAAA-MM-JJ, nombres conservés', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Relevé');
    sheet.addRow(['Date', 'Libellé', 'Montant']);
    sheet.addRow([new Date(Date.UTC(2026, 2, 5)), 'Loyer', -8000]);
    sheet.addRow([
      new Date(Date.UTC(2026, 2, 6)),
      { richText: [{ text: 'Vente ' }, { text: 'comptoir' }] },
      1250.5,
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    expect(detectFormat(buffer)).toBe('XLSX');
    expect(detectFormat(Buffer.from('Date;Montant'))).toBe('CSV');
    const table = await readXlsx(buffer, 100);
    expect(table.rows).toEqual([
      { rowNumber: 2, cells: ['2026-03-05', 'Loyer', -8000] },
      { rowNumber: 3, cells: ['2026-03-06', 'Vente comptoir', 1250.5] },
    ]);
  });

  it('refuse un classeur corrompu', async () => {
    await expect(readXlsx(Buffer.from('PK\x03\x04garbage'), 10)).rejects.toThrow(FileReadError);
  });
});
