import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { AttemptsService } from './attempts.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';
import { Allow, IsNumber, IsObject, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { SubjectCode } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

class StartDto {
  @IsOptional()
  @IsString()
  subject?: SubjectCode;
}

class AnswerDto {
  @IsUUID()
  questionId!: string;

  @Allow()
  answer!: unknown;

  @IsNumber()
  @Min(0)
  timeSpentMs!: number;

  @IsOptional()
  @IsObject()
  meta?: { browser?: string; device?: string; networkState?: string };
}

@Controller()
@UseGuards(TenantGuard)
export class AttemptsController {
  constructor(private attempts: AttemptsService) {}

  @Roles('student')
  @Get('student/dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    if (!user.schoolId || !user.studentId) throw new BadRequestException('Invalid student token');
    return this.attempts.studentDashboard(user.studentId, user.schoolId);
  }

  @Roles('student')
  @Post('attempts/start')
  start(@CurrentUser() user: AuthUser, @Body() dto: StartDto) {
    if (!user.schoolId || !user.studentId) throw new BadRequestException('Invalid student token');
    return this.attempts.startOrResume(user.studentId, user.schoolId, dto.subject);
  }

  @Roles('student')
  @Get('attempts/current')
  current(@CurrentUser() user: AuthUser) {
    if (!user.schoolId || !user.studentId) throw new BadRequestException('Invalid student token');
    return this.attempts.getCurrent(user.studentId, user.schoolId);
  }

  @Roles('student')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post('attempts/current/answers')
  answer(@CurrentUser() user: AuthUser, @Body() dto: AnswerDto, @Req() req: Request) {
    if (!user.schoolId || !user.studentId) throw new BadRequestException('Invalid student token');
    return this.attempts.submitAnswer(user.studentId, user.schoolId, {
      ...dto,
      ipAddress: req.ip,
    });
  }

  @Roles('student')
  @Post('attempts/current/submit')
  submit(@CurrentUser() user: AuthUser) {
    if (!user.schoolId || !user.studentId) throw new BadRequestException('Invalid student token');
    return this.attempts.submitSubject(user.studentId, user.schoolId);
  }

  @Roles('platform_admin', 'school_admin')
  @Get('sessions/active')
  activeSessions(@CurrentUser() user: AuthUser, @Query('schoolId') schoolId?: string) {
    const sid = user.role === 'school_admin' ? user.schoolId : schoolId;
    if (!sid) throw new BadRequestException('schoolId required');
    return this.attempts.listActiveSessions(sid);
  }
}
