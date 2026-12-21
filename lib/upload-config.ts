/**
 * Shared upload configuration and future object-storage abstraction.
 * Defaults conservatively to 4 MB so multipart/form-data requests remain
 * within Vercel's 4.5 MB serverless function body limit.
 */
export const DEFAULT_MAX_UPLOAD_MB = 4;
export const DEFAULT_MAX_UPLOAD_BYTES = DEFAULT_MAX_UPLOAD_MB * 1024 * 1024;
export const ALLOWED_UPLOAD_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;

export function maxUploadBytes(): number {
  const raw = Number(process.env.CUBE_MAX_UPLOAD_BYTES);
  if (Number.isFinite(raw) && raw >= 1024 && raw <= 25 * 1024 * 1024) {
    return Math.floor(raw);
  }
  return DEFAULT_MAX_UPLOAD_BYTES;
}

export function maxUploadLabel(): string {
  const mb = maxUploadBytes() / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/**
 * Abstraction for future direct authenticated uploads to private object storage
 * (e.g. Cloudflare R2 or S3-compatible storage) for files larger than 4 MB.
 */
export interface ObjectStorageAdapter {
  putObject(key: string, content: Buffer, mimeType: string): Promise<void>;
  getObject(key: string): Promise<Buffer | undefined>;
  deleteObject(key: string): Promise<void>;
}
