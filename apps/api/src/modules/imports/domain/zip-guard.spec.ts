import { deflateRawSync } from 'node:zlib';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { checkZip } from './zip-guard';

/** Archive ZIP minimale avec une entrée déclarée de la taille voulue. */
function zipWith(name: string, data: Buffer, declaredSize?: number): Buffer {
  const compressed = deflateRawSync(data);
  const fileName = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(declaredSize ?? data.length, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(declaredSize ?? data.length, 24);
  central.writeUInt16LE(fileName.length, 28);
  const centralOffset = local.length + fileName.length + compressed.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + fileName.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, fileName, compressed, central, fileName, eocd]);
}

describe('garde-fou ZIP des classeurs', () => {
  it('accepte un vrai classeur Excel', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Relevé').addRow(['Date', 'Montant']);
    expect(checkZip(Buffer.from(await workbook.xlsx.writeBuffer()))).toBeNull();
  });

  it('refuse une archive qui se décompresse démesurément (bombe ZIP)', () => {
    // 60 Mo de zéros : quelques dizaines de Kio compressés.
    expect(checkZip(zipWith('xl/sheet1.xml', Buffer.alloc(60 * 1024 * 1024)))).toBe(
      'TOO_LARGE_UNCOMPRESSED',
    );
    expect(checkZip(zipWith('x', Buffer.alloc(10 * 1024 * 1024)))).toBe('SUSPICIOUS_RATIO');
  });

  it('refuse ce qui n’est pas une archive ZIP lisible', () => {
    expect(checkZip(Buffer.from('PK\x03\x04 pas une archive'))).toBe('NOT_A_ZIP');
    expect(checkZip(zipWith('x', Buffer.from('a'), 0xffffffff))).toBe('ZIP64_UNSUPPORTED');
  });
});
