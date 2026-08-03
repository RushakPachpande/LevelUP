import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AssessmentsService } from './assessments.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

class CreateAssessmentDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(8)
  grade!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  questionsPerSubject?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  timerMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  warningMinutes?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  passingScore?: number;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsString()
  startsAt?: string;

  @IsOptional()
  @IsString()
  endsAt?: string;
}

@Controller('assessments')
@UseGuards(TenantGuard)
export class AssessmentsController {
  constructor(private assessments: AssessmentsService) {}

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
  ) {
    return this.assessments.list(
      this.resolveSchool(user, schoolId),
      grade ? Number(grade) : undefined,
    );
  }

  @Roles('platform_admin', 'school_admin')
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('schoolId') schoolId?: string) {
    return this.assessments.get(this.resolveSchool(user, schoolId), id);
  }

  @Roles('platform_admin', 'school_admin')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAssessmentDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.assessments.create(this.resolveSchool(user, schoolId), dto, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: Partial<CreateAssessmentDto>,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.assessments.update(this.resolveSchool(user, schoolId), id, dto, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Post(':id/publish')
  publish(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.assessments.publish(this.resolveSchool(user, schoolId), id, user.sub);
  }

  @Roles('platform_admin', 'school_admin')
  @Post(':id/close')
  close(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.assessments.close(this.resolveSchool(user, schoolId), id, user.sub);
  }
}
