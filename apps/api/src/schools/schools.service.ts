import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class SchoolsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  list() {
    return this.prisma.school.findMany({ orderBy: { name: 'asc' } });
  }

  async get(id: string) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('School not found');
    return school;
  }

  async create(name: string, code: string, userId?: string) {
    const normalized = code.toLowerCase();
    const existing = await this.prisma.school.findUnique({ where: { code: normalized } });
    if (existing) throw new ConflictException('School code already exists');
    const school = await this.prisma.school.create({
      data: { name, code: normalized },
    });
    await this.audit.log({
      userId,
      schoolId: school.id,
      action: 'school.create',
      entityType: 'school',
      entityId: school.id,
    });
    return school;
  }

  async update(id: string, data: { name?: string; isActive?: boolean }, userId?: string) {
    const school = await this.prisma.school.update({ where: { id }, data });
    await this.audit.log({
      userId,
      schoolId: id,
      action: 'school.update',
      entityType: 'school',
      entityId: id,
      meta: data,
    });
    return school;
  }
}
