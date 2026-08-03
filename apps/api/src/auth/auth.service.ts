import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AssessmentStatus, StudentAssessmentStatus } from '@prisma/client';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  async adminLogin(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    const accessToken = await this.signAccess({
      sub: user.id,
      role: user.role,
      schoolId: user.schoolId,
      email: user.email,
    });
    const refreshToken = await this.signRefresh({ sub: user.id, role: user.role });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        schoolId: user.schoolId,
      },
    };
  }

  async studentLogin(schoolCode: string, registrationId: string) {
    const school = await this.prisma.school.findUnique({
      where: { code: schoolCode.toLowerCase() },
    });
    if (!school || !school.isActive) {
      throw new UnauthorizedException('Unable to sign in');
    }

    const student = await this.prisma.student.findUnique({
      where: {
        schoolId_registrationId: {
          schoolId: school.id,
          registrationId: registrationId.trim(),
        },
      },
    });
    if (!student || !student.isActive) {
      throw new UnauthorizedException('Unable to sign in');
    }

    const assessment = await this.prisma.assessment.findFirst({
      where: {
        schoolId: school.id,
        grade: student.grade,
        status: AssessmentStatus.published,
        OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] }],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!assessment) {
      throw new UnauthorizedException('Unable to sign in');
    }

    await this.prisma.student.update({
      where: { id: student.id },
      data: {
        lastLoginAt: new Date(),
        lastActivityAt: new Date(),
        status:
          student.status === StudentAssessmentStatus.not_started
            ? StudentAssessmentStatus.in_progress
            : student.status,
      },
    });

    const accessToken = await this.signAccess({
      sub: student.id,
      role: 'student',
      schoolId: school.id,
      studentId: student.id,
    });

    return {
      accessToken,
      student: {
        id: student.id,
        name: student.name,
        registrationId: student.registrationId,
        grade: student.grade,
        schoolId: school.id,
        schoolName: school.name,
        schoolCode: school.code,
      },
    };
  }

  async registerPlatformAdmin(email: string, password: string, name: string) {
    const existing = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(password, 10);
    return this.prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        name,
        role: 'platform_admin',
      },
      select: { id: true, email: true, name: true, role: true },
    });
  }

  async createSchoolAdmin(schoolId: string, email: string, password: string, name: string) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) throw new BadRequestException('School not found');
    const existing = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(password, 10);
    return this.prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        name,
        role: 'school_admin',
        schoolId,
      },
      select: { id: true, email: true, name: true, role: true, schoolId: true },
    });
  }

  private signAccess(payload: Record<string, unknown>) {
    return this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN') || '8h',
    });
  }

  private signRefresh(payload: Record<string, unknown>) {
    return this.jwt.signAsync(payload, {
      secret: this.config.get('REFRESH_SECRET'),
      expiresIn: this.config.get('REFRESH_EXPIRES_IN') || '7d',
    });
  }
}
