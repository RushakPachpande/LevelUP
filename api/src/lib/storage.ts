import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { env } from '../config/env.js';

export type SaveOptions = {
  /** Relative folder under upload root, e.g. `avatars/{userId}` or `questions/grade-5/...` */
  subdir?: string;
};

export interface StorageProvider {
  save(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    options?: SaveOptions,
  ): Promise<{ key: string; url: string }>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}

function sanitizeSegment(value: string, fallback = 'item'): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.\./g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || fallback;
}

export function assessmentSlug(name: string, id: string): string {
  const short = id.replace(/-/g, '').slice(0, 4);
  return `${sanitizeSegment(name, 'assessment')}-${short}`;
}

export function subjectCodeSegment(code: string): string {
  return sanitizeSegment(code, 'subject');
}

class LocalStorageProvider implements StorageProvider {
  private root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  async ensureDir(dir: string) {
    await fs.mkdir(dir, { recursive: true });
  }

  private resolveSafe(key: string) {
    const resolved = path.resolve(this.root, key);
    if (!resolved.startsWith(this.root + path.sep) && resolved !== this.root) {
      throw new Error('Invalid storage key');
    }
    return resolved;
  }

  async save(buffer: Buffer, filename: string, _mimeType: string, options?: SaveOptions) {
    const ext = path.extname(filename) || '';
    const fileName = `${randomUUID()}${ext}`;
    const subdir = options?.subdir
      ? options.subdir
          .split(/[/\\]+/)
          .filter(Boolean)
          .map((s) => sanitizeSegment(s, 'x'))
          .join('/')
      : '';
    const key = subdir ? `${subdir}/${fileName}` : fileName;
    const fullPath = this.resolveSafe(key);
    await this.ensureDir(path.dirname(fullPath));
    await fs.writeFile(fullPath, buffer);
    return { key, url: this.getPublicUrl(key) };
  }

  async delete(key: string) {
    try {
      await fs.unlink(this.resolveSafe(key));
    } catch {
      // ignore missing
    }
  }

  getPublicUrl(key: string) {
    return `/uploads/${key.replace(/\\/g, '/')}`;
  }
}

/** Future: implement S3/R2 using STORAGE_PROVIDER=s3 and env credentials. */
class S3StorageProviderStub implements StorageProvider {
  async save(): Promise<{ key: string; url: string }> {
    throw new Error('S3 storage is not configured yet. Set STORAGE_PROVIDER=local for now.');
  }
  async delete(): Promise<void> {
    throw new Error('S3 storage is not configured yet.');
  }
  getPublicUrl(key: string) {
    return key;
  }
}

export const storage: StorageProvider =
  env.STORAGE_PROVIDER === 's3' ? new S3StorageProviderStub() : new LocalStorageProvider(env.UPLOAD_DIR);

/** Extract storage key from a public /uploads/... url if local. */
export function keyFromUploadUrl(url?: string | null): string | null {
  if (!url) return null;
  const marker = '/uploads/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length).split('?')[0] || null;
}
