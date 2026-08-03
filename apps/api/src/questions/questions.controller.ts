import {
  BadRequestException,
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
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { QuestionsService } from './questions.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';
import { Allow, IsArray, IsEnum, IsInt, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { Difficulty, QuestionStatus, QuestionType, SubjectCode } from '@prisma/client';
import { memoryStorage } from 'multer';

class CreateQuestionDto {
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(8)
  grade!: number;

  @IsEnum(SubjectCode)
  subject!: SubjectCode;

  @IsEnum(QuestionType)
  type!: QuestionType;

  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @IsObject()
  content!: Record<string, unknown>;

  @IsOptional()
  @Allow()
  correctAnswer?: unknown;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;
}

@Controller('questions')
@UseGuards(TenantGuard)
export class QuestionsController {
  constructor(private questions: QuestionsService) {}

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
    @Query('subject') subject?: SubjectCode,
    @Query('type') type?: QuestionType,
    @Query('status') status?: QuestionStatus,
    @Query('q') q?: string,
  ) {
    return this.questions.list(this.resolveSchool(user, schoolId), {
      grade: grade ? Number(grade) : undefined,
      subject,
      type,
      status,
      q,
    });
  }

  @Roles('platform_admin', 'school_admin')
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('schoolId') schoolId?: string) {
    return this.questions.get(this.resolveSchool(user, schoolId), id);
  }

  @Roles('platform_admin', 'school_admin')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateQuestionDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.questions.create(
      this.resolveSchool(user, schoolId),
      {
        ...dto,
        content: dto.content as object,
        correctAnswer: dto.correctAnswer as object | null | undefined,
      },
      user.sub,
    );
  }

  @Roles('platform_admin', 'school_admin')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: Partial<CreateQuestionDto>,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.questions.update(
      this.resolveSchool(user, schoolId),
      id,
      dto as never,
      user.sub,
    );
  }

  @Roles('platform_admin', 'school_admin')
  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.questions.remove(this.resolveSchool(user, schoolId), id, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  import(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('schoolId') schoolId?: string,
  ) {
    if (!file) throw new BadRequestException('file required');
    return this.questions.importCsv(this.resolveSchool(user, schoolId), file.buffer, user.sub);
  }
}
