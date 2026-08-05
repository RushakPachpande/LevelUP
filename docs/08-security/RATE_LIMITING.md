# Rate Limiting

Source: `api/src/app.ts` using `express-rate-limit` ^7.5.0.

Related: [SECURITY_MODEL.md](./SECURITY_MODEL.md) · [../02-system/LOW_LEVEL_ARCHITECTURE.md](../02-system/LOW_LEVEL_ARCHITECTURE.md)

---

## 1. Configured limiters

| Name | Window | Max requests | Applied to |
|------|--------|--------------|------------|
| `limiter` | 60_000 ms | 120 | `app.use('/api', limiter)` — all `/api/*` |
| `authLimiter` | 60_000 ms | 20 | `app.use('/api/auth', authLimiter, authRouter)` |

Both set:

- `standardHeaders: true`
- `legacyHeaders: false`

---

## 2. Stacking on auth routes

`/api/auth/*` passes through **both** the global `/api` limiter and `authLimiter` (mounted as middleware before `authRouter`).

---

## 3. Not rate-limited by these middlewares

| Path | Notes |
|------|-------|
| `GET /health` | Outside `/api` |
| `/uploads/*` | Static middleware, outside `/api` rate limit |

---

## 4. Keying / store

Default `express-rate-limit` in-memory store (library default; no custom `store` or `keyGenerator` in `app.ts`). Multi-instance shared rate limits: **Not implemented in current project.**

---

## 5. Client / UI handling

Dedicated rate-limit UI: **Not implemented in current project.** Clients receive standard HTTP 429 responses from the library when exceeded.

---

## 6. Other throttles (not HTTP rate limits)

| Mechanism | Purpose |
|-----------|---------|
| Attempt sweeper `take: 100` | Batch size per tick (`attempt-sweeper.ts`) |
| Export server timeouts 10 minutes | Long report downloads (`index.ts`) |

These are not IP rate limits.
