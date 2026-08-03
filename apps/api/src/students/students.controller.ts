import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StudentsService } from './students.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { memoryStorage } from 'multer';

class CreateStudentDto {
  @IsString()
  @MinLength(1)
  registrationId!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(8)
  grade!: number;
}

class UpdateStudentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsString()
  phone?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(8)
  grade?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller('students')
@UseGuards(TenantGuard)
export class StudentsController {
  constructor(private students: StudentsService) {}

  private resolveSchool(user: AuthUser, schoolId?: string) {
    if (user.role === 'school_admin') {
      if (!user.schoolId) throw new BadRequestException('No school assigned');
      return user.schoolId;
    }
    if (!schoolId) throw new BadRequestException('schoolId required');
    return schoolId;
  }

  @Roles('platform_admin', 'school_admin')
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('schoolId') schoolId?: string,
    @Query('grade') grade?: string,
    @Query('q') q?: string,
  ) {
    const sid = this.resolveSchool(user, schoolId);
    return this.students.list(sid, {
      grade: grade ? Number(grade) : undefined,
      q,
    });
  }

  @Roles('platform_admin', 'school_admin')
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('schoolId') schoolId?: string) {
    return this.students.get(this.resolveSchool(user, schoolId), id);
  }

  @Roles('platform_admin', 'school_admin')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateStudentDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.students.create(this.resolveSchool(user, schoolId), dto, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.students.update(this.resolveSchool(user, schoolId), id, dto, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.students.remove(this.resolveSchool(user, schoolId), id, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async import(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('schoolId') schoolId?: string,
  ) {
    if (!file) throw new BadRequestException('file required');
    const sid = this.resolveSchool(user, schoolId);
    const name = file.originalname.toLowerCase();
    if (name.endsWith('.csv')) {
      return this.students.importCsv(sid, file.buffer, user.sub);
    }
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      return this.students.importExcel(sid, file.buffer, user.sub);
    }
    throw new BadRequestException('Only CSV or Excel files supported');
  }
}
