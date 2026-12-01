/**
 * Garde-fou contre les « bombes ZIP » : un classeur XLSX est une archive ZIP, et quelques
 * mégaoctets peuvent se décompresser en plusieurs gigaoctets. Avant d'ouvrir le classeur, on lit
 * le répertoire central de l'archive (sans rien décompresser) et on refuse si la taille
 * décompressée totale, le nombre d'entrées ou le taux de compression sont déraisonnables.
 */
export const MAX_XLSX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_XLSX_ENTRIES = 2000;
export const MAX_XLSX_RATIO = 200;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;

export type ZipGuardViolation =
  | 'NOT_A_ZIP'
  | 'TOO_MANY_ENTRIES'
  | 'TOO_LARGE_UNCOMPRESSED'
  | 'SUSPICIOUS_RATIO'
  | 'ZIP64_UNSUPPORTED';

export function checkZip(buffer: Buffer): ZipGuardViolation | null {
  // Fin du répertoire central : dans les 65 557 derniers octets (commentaire de 64 Kio au plus).
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65_557); i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return 'NOT_A_ZIP';
  const entries = buffer.readUInt16LE(eocd + 10);
  const offset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || offset === 0xffffffff) return 'ZIP64_UNSUPPORTED';
  if (entries > MAX_XLSX_ENTRIES) return 'TOO_MANY_ENTRIES';

  let position = offset;
  let total = 0;
  let compressed = 0;
  for (let n = 0; n < entries; n++) {
    if (position + 46 > buffer.length || buffer.readUInt32LE(position) !== CENTRAL_SIGNATURE)
      return 'NOT_A_ZIP';
    const compressedSize = buffer.readUInt32LE(position + 20);
    const uncompressedSize = buffer.readUInt32LE(position + 24);
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff)
      return 'ZIP64_UNSUPPORTED';
    total += uncompressedSize;
    compressed += compressedSize;
    if (total > MAX_XLSX_UNCOMPRESSED_BYTES) return 'TOO_LARGE_UNCOMPRESSED';
    position +=
      46 +
      buffer.readUInt16LE(position + 28) +
      buffer.readUInt16LE(position + 30) +
      buffer.readUInt16LE(position + 32);
  }
  if (compressed > 0 && total / compressed > MAX_XLSX_RATIO && total > 5 * 1024 * 1024)
    return 'SUSPICIOUS_RATIO';
  return null;
}
