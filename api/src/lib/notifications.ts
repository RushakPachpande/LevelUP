import { prisma } from './prisma.js';
import { NotificationTargetType, Role } from '@prisma/client';

export async function createNotification(input: {
  schoolId: string;
  targetType: NotificationTargetType;
  targetId: string;
  type: string;
  title: string;
  body?: string;
  payload?: unknown;
}) {
  return prisma.notification.create({
    data: {
      schoolId: input.schoolId,
      targetType: input.targetType,
      targetId: input.targetId,
      type: input.type,
      title: input.title,
      body: input.body,
      payload: input.payload as object | undefined,
    },
  });
}

/** Notify every active admin (optionally scoped to a school). */
export async function notifySchoolAdmins(input: {
  schoolId: string;
  type: string;
  title: string;
  body?: string;
  payload?: unknown;
}) {
  const admins = await prisma.user.findMany({
    where: {
      isActive: true,
      role: Role.admin,
      OR: [{ schoolId: input.schoolId }, { schoolId: null }],
    },
    select: { id: true },
  });
  await Promise.all(
    admins.map((admin) =>
      createNotification({
        schoolId: input.schoolId,
        targetType: 'user',
        targetId: admin.id,
        type: input.type,
        title: input.title,
        body: input.body,
        payload: input.payload,
      }),
    ),
  );
}
