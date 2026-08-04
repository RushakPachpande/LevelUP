import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('15m'),
  PORT: z.coerce.number().default(3000),
  /** Bind address. Use 127.0.0.1 in production behind nginx. */
  HOST: z.string().default('0.0.0.0'),
  UPLOAD_DIR: z.string().default('./uploads'),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  OPENROUTER_API_KEY: z.string().optional().default(''),
  OPENROUTER_MODEL: z.string().default('openai/gpt-4o-mini'),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  /** Assessment disconnect behaviour: pause-timer | start-over | none */
  TIMER_FUNCTION: z.enum(['pause-timer', 'start-over', 'none']).default('start-over'),
  /** Client heartbeat interval guidance (ms) */
  HEARTBEAT_INTERVAL_MS: z.coerce.number().int().positive().default(20_000),
  /** Sweeper: no heartbeat for this long ⇒ disconnected (ms) */
  HEARTBEAT_TIMEOUT_MS: z.coerce.number().int().positive().default(45_000),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
