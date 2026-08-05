# Error Handling

**Source:** [`api/src/lib/errors.ts`](../../api/src/lib/errors.ts), [`api/src/lib/prisma-errors.ts`](../../api/src/lib/prisma-errors.ts), route-level `AppError` throws.

## AppError

```ts
class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  )
}
```

JSON response shape:

```json
{ "error": "<message>", "code": "<optional code>" }
```

(`code` omitted when undefined — Express `res.json` still may include `code: undefined` depending on serialization; source passes `code: err.code`.)

## Global handler (`errorHandler`)

Order of handling:

1. **`AppError`** → `statusCode` + `{ error, code }`
2. **`multer.MulterError`** → 400 + `{ error: message, code: err.code }`  
   - `LIMIT_FILE_SIZE` gets a composed max-size message using avatar/question/import limits
3. **Error message `Only image uploads are allowed`** → 400 `{ code: 'INVALID_FILE_TYPE' }`
4. **`mapPrismaError`** → if `AppError`, return it; if somehow Zod, 400 validation
5. Else **`console.error`** → 500 `{ error: 'Internal server error' }` (no stack to client)

Zod (from `validateBody` / `validateQuery`):

```json
{
  "error": "Validation failed",
  "details": { /* ZodError.flatten() */ }
}
```

## Prisma unique conflicts ([`prisma-errors.ts`](../../api/src/lib/prisma-errors.ts))

`P2002` → 409 `DUPLICATE` with message depending on meta `target` fields:

| Target hint | Message |
|-------------|---------|
| `label` | A grade with this label already exists |
| `level` | A grade with this level already exists |
| `code` | A subject with this code already exists |
| `registrationId` / registration | Registration ID already exists |
| `name` | A subject with this name already exists |
| other | Duplicate value not allowed |

## Documented error codes (from source strings)

| Code | Typical status | Where |
|------|----------------|-------|
| `SESSION_INVALID` | 401 | requireAuth (missing sid / mismatch) |
| `SESSION_REVOKED` | 401 | requireAuth expired/revoked session |
| `SESSION_KICKED` | 401 | sessionVersion mismatch (“Signed in elsewhere”) |
| `REFRESH_MISSING` | 401 | `/auth/refresh` |
| `REFRESH_REUSE` | 401 | refresh reuse attack |
| `REFRESH_EXPIRED` | 401 | refresh invalid/expired |
| `TOTP_REQUIRED` | 401 | admin login (JSON returned directly, not always AppError) |
| `TOTP_REPLACE_REQUIRED` | 400 | totp setup when already enabled |
| `NO_ASSESSMENT` | 403 | student login |
| `ACTIVE_SESSION` | 409 | student/admin login conflict |
| `ACTIVE_ASSESSMENT` | 409 | student login with in-progress attempt |
| `ASSESSMENT_NOT_STARTED` | 403 | assessment-access |
| `ASSESSMENT_ENDED` | 403 | assessment-access |
| `DUPLICATE` | 409 | Prisma P2002 |
| `INVALID_FILE_TYPE` | 400 | avatar non-image |
| Multer codes e.g. `LIMIT_FILE_SIZE` | 400 | uploads |

Special login conflict bodies (409) also include:

```json
{
  "error": "...",
  "code": "ACTIVE_SESSION" | "ACTIVE_ASSESSMENT",
  "requiresForce": true,
  "assessmentInProgress": true | false
}
```

(Student path includes `assessmentInProgress`; admin path does not.)

## Import validation (non-AppError JSON)

Question import context mismatch returns **400** directly:

```json
{
  "error": "Import blocked for …",
  "errors": ["Row N: …"],
  "created": 0
}
```

Student/question import row failures often return **200** with `{ created, updated?, errors: string[] }` without aborting the whole request (except question grade/subject context block above).

## Export streaming errors

[`reports/routes.ts`](../../api/src/modules/reports/routes.ts): if headers already sent, logs `[reports-export]` and `res.destroy()` instead of `next(err)`.

## Rate limit errors

`express-rate-limit` default responses apply when exceeded (standard headers enabled). Exact body is library-default — not customized in project source.

## Related

- [MIDDLEWARE.md](./MIDDLEWARE.md)
- [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md)
