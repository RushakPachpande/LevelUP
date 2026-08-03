import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

/** Ensures school-scoped admins cannot access other tenants. Platform admins bypass. */
@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) return false;
    if (user.role === 'platform_admin') return true;

    const paramSchoolId = req.params.schoolId || req.body?.schoolId || req.query?.schoolId;
    if (paramSchoolId && user.schoolId && paramSchoolId !== user.schoolId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return true;
  }
}
