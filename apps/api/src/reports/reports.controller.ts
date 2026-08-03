import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';
import type { Response } from 'express';

@Controller('reports')
@UseGuards(TenantGuard)
export class ReportsController {
  constructor(private reports: ReportsService) {}

  private resolveSchool(user: AuthUser, schoolId?: string) {
    if (user.role === 'school_admin') {
      if (!user.schoolId) throw new BadRequestException('No school assigned');
      return user.schoolId;
    }
    if (!schoolId) throw new BadRequestException('schoolId required');
    return schoolId;
  }

  @Roles('platform_admin', 'school_admin')
  @Get('students')
  students(
    @CurrentUser() user: AuthUser,
    @Query('schoolId') schoolId?: string,
    @Query('studentId') studentId?: string,
  ) {
    return this.reports.studentReport(this.resolveSchool(user, schoolId), studentId);
  }

  @Roles('platform_admin', 'school_admin')
  @Get('grades')
  grades(
    @CurrentUser() user: AuthUser,
    @Query('grade') grade: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.reports.gradeReport(this.resolveSchool(user, schoolId), Number(grade));
  }

  @Roles('platform_admin', 'school_admin')
  @Get('assessments')
  assessments(
    @CurrentUser() user: AuthUser,
    @Query('assessmentId') assessmentId: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.reports.assessmentReport(this.resolveSchool(user, schoolId), assessmentId);
  }

  @Roles('platform_admin', 'school_admin')
  @Get('questions')
  questions(
    @CurrentUser() user: AuthUser,
    @Query('schoolId') schoolId?: string,
    @Query('questionId') questionId?: string,
  ) {
    return this.reports.questionReport(this.resolveSchool(user, schoolId), questionId);
  }

  @Roles('platform_admin', 'school_admin')
  @Get('export/csv')
  @Header('Content-Type', 'text/csv')
  async exportCsv(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
    @Query('schoolId') schoolId?: string,
  ) {
    const csv = await this.reports.exportCsv(this.resolveSchool(user, schoolId));
    res.setHeader('Content-Disposition', 'attachment; filename="levelup-report.csv"');
    res.send(csv);
  }

  @Roles('platform_admin', 'school_admin')
  @Get('export/excel')
  async exportExcel(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
    @Query('schoolId') schoolId?: string,
  ) {
    const buf = await this.reports.exportExcel(this.resolveSchool(user, schoolId));
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="levelup-report.xlsx"');
    res.send(buf);
  }
}
