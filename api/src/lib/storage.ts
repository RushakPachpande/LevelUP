import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { env } from '../config/env.js';

export interface StorageProvider {
  save(buffer: Buffer, filename: string, mimeType: string): Promise<{ key: string; url: string }>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}

class LocalStorageProvider implements StorageProvider {
  private root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  async ensureDir() {
    await fs.mkdir(this.root, { recursive: true });
  }

  async save(buffer: Buffer, filename: string, _mimeType: string) {
    await this.ensureDir();
    const ext = path.extname(filename) || '';
    const key = `${randomUUID()}${ext}`;
    await fs.writeFile(path.join(this.root, key), buffer);
    return { key, url: this.getPublicUrl(key) };
  }

  async delete(key: string) {
    try {
      await fs.unlink(path.join(this.root, key));
    } catch {
      // ignore missing
    }
  }

  getPublicUrl(key: string) {
    return `/uploads/${key}`;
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
