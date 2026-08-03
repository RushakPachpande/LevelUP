import { prisma } from './prisma.js';
import { NotificationTargetType } from '@prisma/client';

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
