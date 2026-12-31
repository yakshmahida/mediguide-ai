import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DEFAULT_STORAGE_DIR = path.resolve(process.cwd(), 'uploads/reports');

export const ALLOWED_REPORT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const MAX_REPORT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function getStorageDir(): string {
  const configured = process.env.REPORT_STORAGE_DIR
    ? path.resolve(process.env.REPORT_STORAGE_DIR)
    : DEFAULT_STORAGE_DIR;
  if (!fs.existsSync(configured)) {
    fs.mkdirSync(configured, { recursive: true });
  }
  return configured;
}

function sanitizeExtension(fileName: string, mimeType: string): string {
  const mimeMap: Record<string, string> = {
    'application/pdf': '.pdf',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  if (mimeMap[mimeType.toLowerCase()]) {
    return mimeMap[mimeType.toLowerCase()];
  }
  const ext = path.extname(fileName || '').toLowerCase();
  if (['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    return ext === '.jpeg' ? '.jpg' : ext;
  }
  return '.bin';
}

export function isValidReportFile(mimeType: string, dataUrl?: string): { valid: boolean; error?: string } {
  if (!ALLOWED_REPORT_MIME_TYPES.has((mimeType || '').toLowerCase())) {
    return {
      valid: false,
      error: `Unsupported file type '${mimeType}'. Allowed types: PDF, JPEG, PNG, WebP.`,
    };
  }

  if (dataUrl && dataUrl.startsWith('data:')) {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx !== -1) {
      const base64Part = dataUrl.slice(commaIdx + 1);
      const estimatedBytes = Math.floor((base64Part.length * 3) / 4);
      if (estimatedBytes > MAX_REPORT_SIZE_BYTES) {
        return {
          valid: false,
          error: 'File exceeds the maximum allowed size of 10 MB.',
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Persists a base64 data URL medical report outside the public web root
 * with a cryptographically random filename. Returns the relative storage key.
 */
export function saveReportDataUrl(
  reportId: string,
  fileName: string,
  mimeType: string,
  dataUrl: string
): string | null {
  try {
    if (!dataUrl || !dataUrl.startsWith('data:')) {
      return null;
    }
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;

    const base64Data = dataUrl.slice(commaIdx + 1);
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > MAX_REPORT_SIZE_BYTES) {
      throw new Error('File exceeds the maximum allowed size of 10 MB.');
    }

    const storageDir = getStorageDir();
    const ext = sanitizeExtension(fileName, mimeType);
    const safeKey = `${reportId.replace(/[^a-zA-Z0-9_-]/g, '')}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    const targetPath = path.resolve(storageDir, safeKey);

    if (!targetPath.startsWith(storageDir + path.sep)) {
      throw new Error('Invalid storage path detected.');
    }

    fs.writeFileSync(targetPath, buffer);
    return safeKey;
  } catch (err) {
    console.error('Failed to persist report file to storage:', err);
    return null;
  }
}

export function resolveReportStoragePath(storageKey: string): string | null {
  if (!storageKey) return null;
  const storageDir = getStorageDir();
  const safeBase = path.basename(storageKey);
  const fullPath = path.resolve(storageDir, safeBase);
  if (!fullPath.startsWith(storageDir + path.sep)) {
    return null;
  }
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function deleteReportFile(storageKey?: string | null): void {
  if (!storageKey) return;
  try {
    const filePath = resolveReportStoragePath(storageKey);
    if (filePath) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.error('Failed to delete report file:', err);
  }
}
