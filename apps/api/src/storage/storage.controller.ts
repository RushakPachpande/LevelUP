import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StorageService } from './storage.service';
import { Roles } from '../common/decorators';
import { TenantGuard } from '../common/tenant.guard';
import { memoryStorage } from 'multer';

@Controller('storage')
@UseGuards(TenantGuard)
export class StorageController {
  constructor(private storage: StorageService) {}

  @Roles('platform_admin', 'school_admin')
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('file required');
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Only images allowed');
    }
    return this.storage.save(file);
  }
}
