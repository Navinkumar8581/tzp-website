import crypto from 'node:crypto';
import path from 'node:path';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;
}

export function sha256(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateSafeObjectKey(prefix: string, originalName: string): {
  objectKey: string;
  extension: string;
} {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const safePrefix = prefix.replace(/[^a-z0-9/_-]/gi, '').replace(/^\/+|\/+$/g, '');
  const uniqueId = crypto.randomUUID();
  const datePart = new Date().toISOString().slice(0, 7).replace('-', '/');
  return {
    objectKey: `${safePrefix}/${datePart}/${uniqueId}${ext}`,
    extension: ext.replace('.', ''),
  };
}

/**
 * Neutralize spreadsheet formula injection when exporting CSV (Admin only).
 */
export function csvEscape(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Verify file magic bytes for common allowed types to prevent spoofed uploads.
 */
export function verifyFileMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  const e = ext.toLowerCase().replace('.', '');
  switch (e) {
    case 'jpg':
    case 'jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'gif':
      return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46;
    case 'webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'pdf':
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    case 'pptx':
      // ZIP header (OOXML)
      return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
    case 'ppt':
      // OLE Compound File header
      return (
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0
      );
    default:
      return false;
  }
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
