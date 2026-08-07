/**
 * pm2 process file for LevelUp API (production).
 *
 * On the VM (from /var/www/html/LevelUP):
 *   cd api && npm ci && npx prisma migrate deploy && npm run build
 *   pm2 start ../deploy/ecosystem.config.cjs
 *   pm2 save && pm2 startup
 *
 * Single instance only — the in-process attempt sweeper is not multi-instance safe.
 * Ensure api/.env exists (dotenv loads it at runtime) with NODE_ENV=production,
 * HOST=127.0.0.1, CORS_ORIGIN for the Azure SWA fronts, etc.
 */
module.exports = {
  apps: [
    {
      name: 'levelup-api',
      cwd: '/var/www/html/LevelUP/api',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 20,
      min_uptime: '5s',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
