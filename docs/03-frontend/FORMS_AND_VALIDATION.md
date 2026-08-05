# Forms and Validation

Source: form JSX and submit handlers under `web/src/pages/**`, helpers in `web/src/lib/registration-id.ts` and `upload-limits.ts`.

Related: [PAGE_DOCUMENTATION.md](./PAGE_DOCUMENTATION.md) · [UI_BEHAVIOR.md](./UI_BEHAVIOR.md) · [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md)

## Stack

| Library | Status |
|---------|--------|
| React Hook Form | **Not implemented in current project.** |
| Zod / Yup / Valibot | **Not implemented in current project.** |
| Controlled `useState` + native HTML constraints | Implemented |
| Imperative checks before mutate + Sonner / inline errors | Implemented |

Pattern: local form state objects; `onSubmit` / `FormEvent` → validate → `useMutation` or `api()` / `fetch`.

---

## Shared helpers

### Registration ID (`web/src/lib/registration-id.ts`)

| Export | Value / behavior |
|--------|------------------|
| `REG_ID_MAX` | `25` |
| `REG_ID_PATTERN` | `/^[A-Za-z0-9_-]{1,25}$/` |
| `REG_ID_HINT` | “1–25 characters: letters, numbers, hyphen (-), or underscore (_) only. No spaces.” |
| `normalizeRegistrationId` | `trim()` |
| `isValidRegistrationId` | pattern test on normalized |

Used on Students create/edit (HTML `maxLength`, `pattern`, `title`, plus `assertRegId()` toast).

Student login only uses `required` + trim; does **not** call `isValidRegistrationId` client-side.

### Upload limits (`web/src/lib/upload-limits.ts`)

| Limit | Bytes |
|-------|-------|
| Avatar | 5 × 1024² |
| Question image | 10 × 1024² |
| Import (students/questions) | 15 × 1024² |

`assertFileSize(file, max, label)` throws `Error` with “Maximum size is N MB.”

---

## Validation techniques used

1. **Native HTML:** `required`, `type="email"`, `type="password"`, `type="number"`, `minLength`, `maxLength`, `pattern`, `title`, `inputMode="numeric"`, `autoComplete`.
2. **Pre-submit JS:** `toast.error` / early `return` (grade selected, reg id valid).
3. **MutationFn throws:** Questions save builds payload or throws `Error` → `onError` toast.
4. **Server errors:** `ApiError.message` or `Error.message` → inline (login) or toast (admin).
5. **File size:** `assertFileSize` before FormData upload.

Field-level `aria-invalid` / schema-driven error maps: **Not implemented in current project.**

---

## Form inventory

### Student login (`student-login.tsx`)

| Field | Constraints |
|-------|-------------|
| Registration ID | `required`, `autoFocus`, `autoComplete="username"` |

Errors: inline destructive box. Force dialog separate from form validation.

### Admin login (`admin-login.tsx`)

| Field | Constraints |
|-------|-------------|
| Email | `type="email"` `required`; locked on TOTP step |
| Password | `type="password"` `required`; locked on TOTP step |
| TOTP code | `required` when step totp; `inputMode="numeric"` `autoComplete="one-time-code"` |
| Remember device | checkbox (boolean) |

### Admin change password (`admin/layout.tsx` Sheet)

| Field | Constraints |
|-------|-------------|
| Current password | `required` `type="password"` |
| New password | `required` `type="password"` `minLength={8}` |

Toasts on success/failure.

### Students create Sheet / edit Dialog (`students.tsx`)

| Field | Constraints |
|-------|-------------|
| Registration ID | `required`, `maxLength={25}`, `pattern="[A-Za-z0-9_-]{1,25}"`, `title={REG_ID_HINT}`; JS `isValidRegistrationId` |
| Name | `required` |
| Email | `type="email"` optional |
| Phone | optional |
| School | `maxLength={200}` optional |
| Grade | Select required via JS “Select a grade” + submit disabled when `!form.gradeId` on create |
| Active | edit only Select |

Import: accept `.csv,.xlsx,.xls`; size ≤ 15MB.

### Assessments create/edit Sheet (`assessments.tsx`)

Controlled fields: name, gradeId, questionsPerSubject, timerMinutes, warningMinutes, passingScore, shuffleQuestions, shuffleOptions, showScoresToStudent, instructions, startsAt/endsAt (DateTimePicker → ISO), subjectIds (multi + order).

No Zod; numeric fields via `type="number"` and `Number(...)` in payload. Server errors toasted. Client does not block empty name beyond empty string send.

### Questions create/edit Sheet (`questions.tsx`)

Mutation validation:

| Rule | Error message |
|------|---------------|
| Text empty | Question text is required |
| Missing grade/subject | Missing grade/subject context |
| Choice types &lt; 2 filled options | Add at least two options |
| No correct option | Select at least one correct answer |
| Numerical non-finite | Enter a valid numerical answer |
| Short/long text empty reference | Enter a reference answer |

HTML: stem textarea `required`. Image uploads ≤ 10MB. Import ≤ 15MB with rich result Dialog (not only toast).

Question types from `QUESTION_TYPES` in `question-types.ts`: single_mcq, multiple_mcq, true_false, numerical, short_text, long_text, image_mcq, image_selection.

### Users (`users.tsx`)

| Form | Constraints |
|------|-------------|
| Create Sheet | name/email `required`; email `type="email"`; password `required` `minLength={8}` |
| Edit Dialog | name/email `required`; email type; status Select (disabled when editing self) |
| Reset password Sheet | `required` `minLength={8}`; submit disabled if `newPassword.length < 8` |

### Settings (`settings.tsx`)

| Form | Constraints |
|------|-------------|
| TOTP enable | code in local state; enable mutation |
| Replace Sheet | password + code `required` |
| Disable Sheet | password + code `required` |
| Grade Sheet | label `required`; level `required` number (create) |
| Subject Sheet | code `required` (create); name `required`; sortOrder `required` |

### Reports prune (`reports.tsx`)

Password `type="password"`; Action disabled when `!prunePassword.trim()`; Enter key triggers mutate.

### Assessment quiz answers (`assessment.tsx`)

No client “must select an option” gate before Submit — payload may be `null` / empty depending on type; server validates. Numerical converts empty to `null`. Multi types send `selectedMulti` array.

---

## Date / time inputs

Assessments use `DateTimePicker` (calendar + hour + 5-minute steps). Empty clears to `null` ISO in payload. No min/max range validation on client beyond picker UX.

---

## Error presentation patterns

| Pattern | Where |
|---------|-------|
| Inline bordered destructive `<p>` | Student/admin login |
| Sonner toast | Admin CRUD, imports (students), uploads, settings, start subject |
| Import result Dialog | Questions import (structured success/warning/error) |
| RetryBlock | Query load failures (not field validation) |
| ConfirmDialog copy | Warnings before destructive actions (not field errors) |

---

## Autocomplete attributes in use

- `username`, `current-password`, `new-password`, `one-time-code`, `off` (reg id edit)

---

## Absent form capabilities

| Capability | Status |
|------------|--------|
| Zod schemas | **Not implemented in current project.** |
| React Hook Form | **Not implemented in current project.** |
| Formik | **Not implemented in current project.** |
| Cross-field schema resolver | **Not implemented in current project.** |
| Async uniqueness check before submit (beyond server error) | **Not implemented in current project.** |
| Wizard multi-step form library | **Not implemented in current project.** (Admin login TOTP is manual step state only) |
| Password strength meter UI | **Not implemented in current project.** |
| Captcha | **Not implemented in current project.** |
