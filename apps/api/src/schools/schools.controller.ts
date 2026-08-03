import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { SchoolsService } from './schools.service';
import { Roles } from '../common/decorators';
import { IsBoolean, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';

class CreateSchoolDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9-]+$/)
  code!: string;
}

class UpdateSchoolDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller('schools')
@UseGuards(TenantGuard)
export class SchoolsController {
  constructor(private schools: SchoolsService) {}

  @Roles('platform_admin')
  @Get()
  list() {
    return this.schools.list();
  }

  @Roles('platform_admin', 'school_admin')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.schools.get(id);
  }

  @Roles('platform_admin')
  @Post()
  create(@Body() dto: CreateSchoolDto, @CurrentUser() user: AuthUser) {
    return this.schools.create(dto.name, dto.code, user.sub);
  }

  @Roles('platform_admin')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSchoolDto, @CurrentUser() user: AuthUser) {
    return this.schools.update(id, dto, user.sub);
  }
}
