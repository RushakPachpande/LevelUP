import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export type AuthUser = {
  sub: string;
  role: 'platform_admin' | 'school_admin' | 'student';
  schoolId?: string | null;
  studentId?: string;
  email?: string;
};

export const CurrentUser = createParamDecorator((data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest();
  return request.user;
});
