import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parse } from 'csv-parse/sync';
import * as ExcelJS from 'exceljs';

@Injectable()
export class StudentsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private schoolScope(userSchoolId?: string | null, querySchoolId?: string) {
    if (userSchoolId) return userSchoolId;
    if (!querySchoolId) throw new BadRequestException('schoolId required');
    return querySchoolId;
  }

  list(schoolId: string, opts: { grade?: number; q?: string; take?: number; skip?: number }) {
    return this.prisma.student.findMany({
      where: {
        schoolId,
        ...(opts.grade ? { grade: opts.grade } : {}),
        ...(opts.q
          ? {
              OR: [
                { name: { contains: opts.q, mode: 'insensitive' } },
                { registrationId: { contains: opts.q, mode: 'insensitive' } },
                { email: { contains: opts.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: opts.take ?? 100,
      skip: opts.skip ?? 0,
    });
  }

  async get(schoolId: string, id: string) {
    const student = await this.prisma.student.findFirst({ where: { id, schoolId } });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  async create(
    schoolId: string,
    data: {
      registrationId: string;
      name: string;
      email?: string | null;
      phone?: string | null;
      grade: number;
    },
    userId?: string,
  ) {
    try {
      const student = await this.prisma.student.create({
        data: {
          schoolId,
          registrationId: data.registrationId.trim(),
          name: data.name,
          email: data.email || null,
          phone: data.phone || null,
          grade: data.grade,
        },
      });
      await this.audit.log({
        schoolId,
        userId,
        action: 'student.create',
        entityType: 'student',
        entityId: student.id,
      });
      return student;
    } catch {
      throw new ConflictException('Registration ID already exists for this school');
    }
  }

  async update(
    schoolId: string,
    id: string,
    data: Partial<{
      name: string;
      email: string | null;
      phone: string | null;
      grade: number;
      isActive: boolean;
    }>,
    userId?: string,
  ) {
    await this.get(schoolId, id);
    const student = await this.prisma.student.update({ where: { id }, data });
    await this.audit.log({
      schoolId,
      userId,
      action: 'student.update',
      entityType: 'student',
      entityId: id,
      meta: data,
    });
    return student;
  }

  async remove(schoolId: string, id: string, userId?: string) {
    await this.get(schoolId, id);
    await this.prisma.student.delete({ where: { id } });
    await this.audit.log({
      schoolId,
      userId,
      action: 'student.delete',
      entityType: 'student',
      entityId: id,
    });
    return { ok: true };
  }

  async importCsv(schoolId: string, buffer: Buffer, userId?: string) {
    const rows = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];
    return this.importRows(schoolId, rows, userId);
  }

  async importExcel(schoolId: string, buffer: Buffer, userId?: string) {
    const workbook = new ExcelJS.Workbook();
    // exceljs types expect ArrayBuffer-like; Buffer works at runtime
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('Empty workbook');
    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell, col) => {
      headers[col] = String(cell.value || '').trim();
    });
    const rows: Record<string, string>[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const obj: Record<string, string> = {};
      row.eachCell((cell, col) => {
        obj[headers[col]] = String(cell.value ?? '').trim();
      });
      rows.push(obj);
    });
    return this.importRows(schoolId, rows, userId);
  }

  private async importRows(schoolId: string, rows: Record<string, string>[], userId?: string) {
    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const [i, row] of rows.entries()) {
      const registrationId =
        row.registrationId || row.registration_id || row['Registration ID'] || row.RegistrationID;
      const name = row.name || row.Name || row['Student Name'];
      const gradeRaw = row.grade || row.Grade;
      const email = row.email || row.Email || null;
      const phone = row.phone || row.Phone || null;
      const grade = Number(gradeRaw);
      if (!registrationId || !name || ![5, 6, 7, 8].includes(grade)) {
        errors.push(`Row ${i + 2}: invalid data`);
        skipped++;
        continue;
      }
      try {
        await this.prisma.student.create({
          data: {
            schoolId,
            registrationId: String(registrationId).trim(),
            name: String(name).trim(),
            email: email ? String(email) : null,
            phone: phone ? String(phone) : null,
            grade,
          },
        });
        created++;
      } catch {
        skipped++;
        errors.push(`Row ${i + 2}: duplicate or failed`);
      }
    }

    await this.audit.log({
      schoolId,
      userId,
      action: 'student.import',
      meta: { created, skipped },
    });

    return { created, skipped, errors: errors.slice(0, 20) };
  }
}
