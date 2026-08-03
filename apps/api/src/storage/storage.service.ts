import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';

@Injectable()
export class StorageService {
  private uploadDir: string;

  constructor(config: ConfigService) {
    this.uploadDir = config.get('UPLOAD_DIR') || join(process.cwd(), 'uploads');
    if (!existsSync(this.uploadDir)) mkdirSync(this.uploadDir, { recursive: true });
  }

  save(file: Express.Multer.File) {
    const ext = extname(file.originalname) || '.bin';
    const name = `${randomUUID()}${ext}`;
    const path = join(this.uploadDir, name);
    writeFileSync(path, file.buffer);
    return { filename: name, url: `/uploads/${name}` };
  }
}
