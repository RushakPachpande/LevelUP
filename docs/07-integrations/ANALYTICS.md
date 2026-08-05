# Analytics — LevelUP

## Status

**Not implemented in current project.**

No third-party product analytics SDK (Google Analytics, Mixpanel, Amplitude, PostHog, Segment, etc.) is present in runtime `api/src` or `web/src`. No `gtag`, analytics provider init, or event-tracking module ships with the apps.

---

## What is *not* “analytics events”

These are **in-app reporting** features, not external analytics:

| Capability | Source |
|------------|--------|
| Admin dashboard KPI cards | `GET /api/reports/dashboard`, `web/src/pages/admin/dashboard.tsx` |
| Report lists / student report / Excel export | `api/src/modules/reports/**`, `web/src/pages/admin/reports.tsx` |
| Attempt telemetry columns (`browser`, `device`, `networkState`, `ipAddress`, `timeSpentMs`) | Stored on `AttemptResponse` at answer time — not forwarded to an analytics SaaS |

---

## PRD “Analytics events” sections

Across product PRD features, **Analytics events = Not implemented in current project.**

Do not invent pageview/track calls for the rebuild parity baseline.

---

## AuditLog

`AuditLog` model exists in `schema.prisma`. It is not an external analytics pipeline. Treat productized audit analytics as out of scope unless a specific write path is implemented for a feature (not required for third-party analytics docs).

---

## Rebuild guidance

Adding product analytics is net-new. Parity with current LevelUP does **not** require event instrumentation.
