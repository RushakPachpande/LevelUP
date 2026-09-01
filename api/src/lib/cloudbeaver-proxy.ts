import type { Express, NextFunction, Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Server } from 'node:http';
import { env } from '../config/env.js';

function isCloudbeaverPath(url: string) {
  const pathname = url.split('?')[0] ?? '';
  return pathname === '/cloudbeaver' || pathname.startsWith('/cloudbeaver/');
}

/**
 * Reverse-proxy CloudBeaver under /cloudbeaver.
 * Do not mount at `/cloudbeaver` — Express would strip that prefix on HTTP while
 * WebSocket upgrades keep the full path. pathFilter keeps ROOT_URI intact for both.
 */
export const cloudbeaverProxy = createProxyMiddleware<Request, Response>({
  target: env.CLOUDBEAVER_UPSTREAM,
  changeOrigin: true,
  ws: true,
  xfwd: true,
  pathFilter: '/cloudbeaver',
  on: {
    error(err, _req, res) {
      console.error('[cloudbeaver-proxy]', err.message);
      if (res && 'writeHead' in res) {
        const nodeRes = res as Response;
        if (!nodeRes.headersSent) {
          nodeRes.status(502).json({ error: 'CloudBeaver is unavailable' });
        }
        return;
      }
      if (res && 'destroy' in res && typeof res.destroy === 'function') {
        res.destroy();
      }
    },
  },
});

function redirectBareCloudbeaverPath(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }
  const [pathname, search] = req.originalUrl.split('?');
  if (pathname !== '/cloudbeaver') {
    next();
    return;
  }
  res.redirect(308, search ? `/cloudbeaver/?${search}` : '/cloudbeaver/');
}

export function mountCloudbeaverProxy(app: Express) {
  app.use(redirectBareCloudbeaverPath);
  app.use((req, res, next) => {
    if (!isCloudbeaverPath(req.originalUrl)) {
      next();
      return;
    }
    void cloudbeaverProxy(req, res, (err) => {
      if (!err) {
        next();
        return;
      }
      if (res.headersSent) return;
      console.error('[cloudbeaver-proxy]', err.message);
      res.status(502).json({ error: 'CloudBeaver is unavailable' });
    });
  });
}

export function attachCloudbeaverUpgrade(server: Server) {
  server.on('upgrade', cloudbeaverProxy.upgrade);
}
