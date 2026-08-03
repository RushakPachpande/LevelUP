import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  log(input: {
    schoolId?: string | null;
    userId?: string | null;
    action: string;
    entityType?: string;
    entityId?: string;
    meta?: unknown;
    ipAddress?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        schoolId: input.schoolId || null,
        userId: input.userId || null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        meta: input.meta as object | undefined,
        ipAddress: input.ipAddress,
      },
    });
  }

  list(schoolId?: string, take = 50) {
    return this.prisma.auditLog.findMany({
      where: schoolId ? { schoolId } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  }
}
