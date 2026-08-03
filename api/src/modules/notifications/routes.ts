import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { AuthedRequest, requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../lib/errors.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const targetType = req.auth!.typ === 'student' ? 'student' : 'user';
    const notifications = await prisma.notification.findMany({
      where: { targetType, targetId: req.auth!.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const unread = notifications.filter((n) => !n.readAt).length;
    res.json({ notifications, unread });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', async (req: AuthedRequest, res, next) => {
  try {
    const targetType = req.auth!.typ === 'student' ? 'student' : 'user';
    const n = await prisma.notification.findFirst({
      where: { id: req.params.id, targetType, targetId: req.auth!.sub },
    });
    if (!n) throw new AppError(404, 'Not found');
    const updated = await prisma.notification.update({
      where: { id: n.id },
      data: { readAt: new Date() },
    });
    res.json({ notification: updated });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', async (req: AuthedRequest, res, next) => {
  try {
    const targetType = req.auth!.typ === 'student' ? 'student' : 'user';
    await prisma.notification.updateMany({
      where: { targetType, targetId: req.auth!.sub, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
