# Middleware

## Application middleware ([`api/src/app.ts`](../../api/src/app.ts))

| Middleware | Config / behavior |
|------------|-------------------|
| `trust proxy` | `1` |
| `helmet` | `crossOriginResourcePolicy: { policy: 'cross-origin' }` |
| `cors` | Origins from `CORS_ORIGIN` (comma-split/trim); `credentials: true`; `exposedHeaders: ['Content-Disposition']` |
| `cookieParser` | Parses cookies (`levelup_rt`, `levelup_td`) |
| `express.json` | Limit `2mb` |
| `express-rate-limit` (`limiter`) | `windowMs: 60000`, `max: 120`, `standardHeaders: true`, `legacyHeaders: false` — applied to `/api` |
| `express-rate-limit` (`authLimiter`) | `windowMs: 60000`, `max: 20` — applied to `/api/auth` (in addition to `/api` limiter) |
| `express.static` | `/uploads` → `path.resolve(env.UPLOAD_DIR)` |
| `errorHandler` | Last; see [ERROR_HANDLING.md](./ERROR_HANDLING.md) |

**Not implemented in current project:** request logging middleware, CSRF middleware, compression middleware, custom request-id middleware, OpenAPI middleware.

## Auth middleware ([`api/src/middleware/auth.ts`](../../api/src/middleware/auth.ts))

### `requireAuth`

- Async; sets `req.auth: JwtPayload` on success
- Failures → `AppError(401, …)` with optional codes: `SESSION_INVALID`, `SESSION_REVOKED`, `SESSION_KICKED`
- Non-`AppError` verify failures → generic 401 Unauthorized

### `requireRoles(...roles)`

- Sync; needs prior `requireAuth`
- Missing/wrong role → `AppError(403, 'Forbidden')`

### Exports

- `requireAdmin = requireRoles('admin')`
- `requireStudent = requireRoles('student')`
- Type `AuthedRequest = Request & { auth?: JwtPayload }`

## Validation middleware ([`api/src/middleware/validate.ts`](../../api/src/middleware/validate.ts))

### `validateBody(schema)`

- `req.body = schema.parse(req.body)`
- Zod failures bubble to `errorHandler` as `ZodError` → 400 `{ error: 'Validation failed', details: flatten() }`

### `validateQuery(schema)`

- Sets `(req as any).validatedQuery = schema.parse(req.query)`
- **Usage in current routers:** Not implemented in current project (helper exists; no route module calls `validateQuery`). Query params are parsed manually with `String(req.query…)` / `Number(…)`.

## Multer (inline in routers)

Not shared middleware files; configured per route:

| Location | Limits | Notes |
|----------|--------|-------|
| `students/routes.ts` | `importBytes` (15MB) | `upload.single('file')` |
| `questions/routes.ts` | `questionImageBytes` (10MB) / `importBytes` (15MB) | image + import |
| `users/routes.ts` | `avatarBytes` (5MB) | `fileFilter` requires `image/*`; else Error `Only image uploads are allowed` |

Multer errors handled in [`api/src/lib/errors.ts`](../../api/src/lib/errors.ts).

## Rate limit summary for docs

| Scope | Limit |
|-------|-------|
| Global `/api` | **120 / min** |
| `/api/auth` | **20 / min** (stacked with global) |
| `/health`, `/uploads` | No rate limiter in `app.ts` |

## Related

- [AUTHENTICATION.md](./AUTHENTICATION.md)
- [ERROR_HANDLING.md](./ERROR_HANDLING.md)
