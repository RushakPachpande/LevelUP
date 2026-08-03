import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';

@Controller('audit-logs')
@UseGuards(TenantGuard)
export class AuditController {
  constructor(private audit: AuditService) {}

  @Roles('platform_admin', 'school_admin')
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('schoolId') schoolId?: string) {
    const sid = user.role === 'platform_admin' ? schoolId : user.schoolId || undefined;
    return this.audit.list(sid);
  }
}
