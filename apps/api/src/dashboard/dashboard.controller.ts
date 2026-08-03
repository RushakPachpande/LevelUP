import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { Roles } from '../common/decorators';
import { CurrentUser, AuthUser } from '../common/current-user.decorator';
import { TenantGuard } from '../common/tenant.guard';

@Controller('dashboard')
@UseGuards(TenantGuard)
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Roles('platform_admin', 'school_admin')
  @Get()
  stats(@CurrentUser() user: AuthUser, @Query('schoolId') schoolId?: string) {
    const sid = this.dashboard.resolveSchoolId(user, schoolId);
    return this.dashboard.adminStats(sid);
  }
}
