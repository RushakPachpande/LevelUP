# Emails — LevelUP

## Status

**Not implemented in current project.**

There is no SMTP transport, mailer package, template renderer, or outbound email send path under `api/src` or `web/src`.

---

## What exists that is *not* email sending

| Item | Reality | Source |
|------|---------|--------|
| `Student.email` / `User.email` | Stored fields for roster/account identity | `schema.prisma` |
| Student search by email | Filter/search only | students routes |
| Import/export columns named email | Data fields | students import; reports |
| Mail icon in students UI | Display affordance only | `web/src/pages/admin/students.tsx` |
| In-app `Notification` | Database + bell UI; not emailed | `notifications` module |

---

## Flows that would typically email (absent)

| Flow | Status |
|------|--------|
| Forgot password / reset link | Not implemented in current project. |
| Admin invite email | Not implemented in current project. |
| Assessment published email to students | Not implemented in current project. |
| Score report email | Not implemented in current project. |
| TOTP backup codes email | Not implemented in current project. |

Password change/reset is in-app only (`/api/users/me/change-password`, `/api/users/:id/reset-password`).

---

## Legacy note

`reference-apps/backend` includes nodemailer usage. It is **not** part of LevelUP runtime (`README.md`).

---

## Rebuild guidance

If LevelUP-2 adds email, treat it as net-new: choose provider, templates, and which notification types leave the in-app channel. Current parity requires **no** email.
