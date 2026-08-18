import { createApp } from './app.js';
import { env } from './config/env.js';
import { attachCloudbeaverUpgrade } from './lib/cloudbeaver-proxy.js';
import { startAttemptSweeper } from './lib/attempt-sweeper.js';

const app = createApp();

/** Large report exports (1000+ students × 40+ Q/subject) can take several minutes. */
const EXPORT_TIMEOUT_MS = 10 * 60 * 1000;

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`LevelUp API listening on http://${env.HOST}:${env.PORT}`);
  startAttemptSweeper();
});

attachCloudbeaverUpgrade(server);

server.requestTimeout = EXPORT_TIMEOUT_MS;
server.headersTimeout = EXPORT_TIMEOUT_MS + 5_000;
