import { createApp } from './app.js';
import { env } from './config/env.js';
import { startAttemptSweeper } from './lib/attempt-sweeper.js';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`LevelUp API listening on http://localhost:${env.PORT}`);
  startAttemptSweeper();
});
