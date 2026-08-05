# Design Patterns

Patterns actually present in LevelUP source (not aspirational). Each claim cites files.

Related: [LOW_LEVEL_ARCHITECTURE.md](./LOW_LEVEL_ARCHITECTURE.md) · [../04-backend/API_ARCHITECTURE.md](../04-backend/API_ARCHITECTURE.md)

---

## 1. App factory

`createApp()` in `api/src/app.ts` builds and returns an Express app without listening. `index.ts` owns listen + sweeper. Enables testing the app without binding a port.

---

## 2. Modular routers (feature folders)

Each domain exports an Express `Router` from `modules/<domain>/routes.ts`, mounted under `/api/<domain>` in `app.ts`. Reports splits read/export logic into `service.ts`.

No NestJS modules, no DI container, no Controllers/Services class hierarchy.

---

## 3. Middleware composition for authZ

- Higher-order `requireRoles(...roles)` returns Express middleware (`middleware/auth.ts`).
- Shortcuts: `requireAdmin`, `requireStudent`.
- Router-level `.use(requireAuth, requireAdmin)` for admin domains; per-route guards on `attempts` and select `auth` routes.

---

## 4. Schema validation middleware

`validateBody` / `validateQuery` parse with Zod and replace/attach validated data (`middleware/validate.ts`). Invalid input surfaces as `ZodError` in `errorHandler`.

Env config uses the same library: Zod parse of `process.env` (`config/env.ts`).

---

## 5. Typed error + central handler

`AppError(statusCode, message, code?)` (`lib/errors.ts`). Handler maps:

- `AppError` → JSON error
- `MulterError` → upload limit message
- Prisma errors via `mapPrismaError`
- Zod → 400 details
- else 500

---

## 6. Strategy / provider for storage

`StorageProvider` interface with `LocalStorageProvider` and `S3StorageProviderStub`; export chosen by `env.STORAGE_PROVIDER` (`lib/storage.ts`). Classic strategy selection at module load.

---

## 7. Session rotation (refresh token family)

Opaque refresh tokens hashed (SHA-256), stored in `AuthSession`, rotated with `replacedById` chain and reuse detection (`lib/auth-sessions.ts`). Cookie transport + Bearer access JWT split.

---

## 8. Single-session kick via version counter

`User.sessionVersion` / `Student.sessionVersion` incremented on login; JWT carries version; `requireAuth` compares (`middleware/auth.ts`, auth login routes).

---

## 9. In-process scheduled sweeper

`setInterval` poller with re-entrancy guard (`running` flag) in `lib/attempt-sweeper.ts`. Not a distributed job pattern.

---

## 10. Pipeline for subjective grading

Ordered stages in `gradeSubjectiveAnswer` (`scoring/subjective-pipeline.ts`): heuristic → OpenRouter → confidence/fallback review flags. Constants in `scoring/types.ts`.

---

## 11. Forward-only quiz cursor

`SubjectAttempt.currentIndex` advanced on answer; previous questions not re-served by `GET .../current` logic (`modules/attempts/routes.ts`). Discard-and-recreate for incomplete attempts instead of pause/resume.

---

## 12. Notification fan-out helper

`notifySchoolAdmins` loads admin users and `Promise.all` creates rows (`lib/notifications.ts`). No event bus.

---

## 13. SPA providers composition

`App.tsx`: `QueryClientProvider` → `ThemeProvider` → `AuthProvider` → `BrowserRouter` → lazy `Routes`. Context for auth/theme; React Query for server cache.

---

## 14. API client with single-flight refresh

`refreshPromise` shared promise in `web/src/lib/api.ts` prevents concurrent refresh storms; `bindAccessToken` injects getter/setter from `AuthProvider`.

---

## 15. Lazy route code splitting

`React.lazy` page imports in `App.tsx` plus Vite `rolldownOptions` vendor groups (`vite.config.ts`).

---

## 16. Patterns not used

| Pattern | Status |
|---------|--------|
| CQRS / event sourcing | Not implemented in current project |
| Repository interfaces over Prisma | Not implemented in current project |
| GraphQL | Not implemented in current project |
| WebSockets / SSE | Not implemented in current project |
| Redux / Zustand global store | Not implemented in current project |
| Server Components / Next.js | Not implemented in current project |
| Hexagonal ports beyond storage stub | Not implemented in current project |
