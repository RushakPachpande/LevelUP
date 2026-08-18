import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { env } from './config/env.js';
import { errorHandler } from './lib/errors.js';
import { mountCloudbeaverProxy } from './lib/cloudbeaver-proxy.js';
import { authRouter } from './modules/auth/routes.js';
import { studentsRouter } from './modules/students/routes.js';
import { questionsRouter } from './modules/questions/routes.js';
import { assessmentsRouter } from './modules/assessments/routes.js';
import { settingsRouter } from './modules/settings/routes.js';
import { notificationsRouter } from './modules/notifications/routes.js';
import { attemptsRouter } from './modules/attempts/routes.js';
import { reportsRouter } from './modules/reports/routes.js';
import { usersRouter } from './modules/users/routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  // Before helmet/json so CloudBeaver CSP, GraphQL bodies, and WS are not rewritten.
  mountCloudbeaverProxy(app);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  const limiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'levelup-api', time: new Date().toISOString() });
  });

  app.use('/api', limiter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/questions', questionsRouter);
  app.use('/api/assessments', assessmentsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/attempts', attemptsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/users', usersRouter);

  app.use(errorHandler);
  return app;
}
