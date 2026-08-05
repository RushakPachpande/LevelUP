# Storage — LevelUP

> Source: `api/src/lib/storage.ts`, `api/src/config/env.ts`, `api/src/app.ts`, upload call sites in `questions/routes.ts` and `users/routes.ts`, settings UI copy.

---

## Status overview

| Provider | Status |
|----------|--------|
| **Local disk** | Implemented (default) |
| **S3** | Stub — throws on save/delete |

---

## Configuration

| Env | Default | Meaning |
|-----|---------|---------|
| `STORAGE_PROVIDER` | `local` | `local` \| `s3` |
| `UPLOAD_DIR` | `./uploads` | Root directory for local provider |

Parsed in `api/src/config/env.ts`.

---

## Interface

`StorageProvider` (`storage.ts`):

- `save(buffer, filename, mimeType, options?: { subdir })` → `{ key, url }`
- `delete(key)`
- `getPublicUrl(key)`

Factory:

```text
env.STORAGE_PROVIDER === 's3' → S3StorageProviderStub
else → LocalStorageProvider(UPLOAD_DIR)
```

---

## Local provider (implemented)

| Behavior | Detail |
|----------|--------|
| Path safety | `resolveSafe` rejects keys escaping root |
| Filename | `{uuid}{ext}` from original extension |
| Subdir | Split/sanitize segments (max 80 slug chars) |
| Public URL | `/uploads/{key}` with forward slashes |
| Static serve | `app.use('/uploads', express.static(UPLOAD_DIR))` in `app.ts` |
| Delete missing | Ignored (try/catch) |

### Helpers

- `assessmentSlug(name, id)` — sanitized name + first 4 hex of id  
- `subjectCodeSegment(code)` — sanitized code  
- `keyFromUploadUrl(url)` — extract key from `/uploads/...` local URLs only  

### Call sites / layouts

| Use | Subdir pattern | Limit |
|-----|----------------|-------|
| Question images | `questions/grade-{level}/{assessmentSlug}/{subjectCode}/` | 10 MB |
| Avatars | `avatars/{userId}` | 5 MB |

Limits: `api/src/lib/upload-limits.ts` (mirrored in `web/src/lib/upload-limits.ts`).

---

## S3 stub (not implemented)

`S3StorageProviderStub`:

- `save` → throws `S3 storage is not configured yet. Set STORAGE_PROVIDER=local for now.`
- `delete` → throws `S3 storage is not configured yet.`
- `getPublicUrl` → returns key unchanged  

No AWS SDK dependency in `api/package.json`. No bucket/credential env vars in `env.ts`.

Admin Settings UI states local is active and S3 is for later (`web/src/pages/admin/settings.tsx`).

---

## Client URL resolution

`web/src/lib/media.ts` / `api.ts` `assetUrl`:

- Relative `/uploads/...` prefixed with API origin  
- Absolute / data URLs passed through  
- Google Drive share links rewritten to thumbnail URLs in UI helper  

---

## Not implemented

| Capability | Status |
|------------|--------|
| Working S3/R2 upload | Not implemented in current project. |
| Signed URLs | Not implemented in current project. |
| CDN | Not implemented in current project. |
| Image virus scanning | Not implemented in current project. |
| Automatic orphan cleanup job | Not implemented in current project. (avatar replace deletes previous key only) |
