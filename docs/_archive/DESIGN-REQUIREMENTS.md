# LevelUp — Design Requirements

| | |
|---|---|
| **Document type** | UI/UX design requirements |
| **Product** | LevelUp — Intelligent Assessment Platform |
| **Organization** | Fureinc (“Become Future Ready”) |
| **Audience** | Product designers, UX writers, design contractors, design agents |
| **Companion** | Product rules: [`PRD.md`](./PRD.md) · Stitch prompts: [`STITCH-DESIGN-BRIEF.md`](./STITCH-DESIGN-BRIEF.md) |
| **Status** | MVP is implemented and usable; design work elevates clarity, brand, and exam-mode UX |

---

## 1. Purpose of this document

This document defines **what the UI/UX must achieve**. It is the contract between product/engineering and design.

A designer reading only this file should be able to:

1. Understand who uses LevelUp and what they must accomplish.
2. Know which screens exist and what each must contain.
3. Apply the correct brand, tone, and interaction rules.
4. Deliver designs that engineering can implement without inventing missing product behavior.

**Do not redesign the product model.** Preserve assessment rules (sequential subjects, one question at a time, no skip/back). Improve how those rules feel and read.

---

## 2. Product summary

**LevelUp** is a school assessment web app. Schools run timed, grade-scoped assessments. Students authenticate with a **Registration ID** (no self-signup). Admins configure academic structure, students, questions, assessments, and reports.

It replaces legacy BrainPulses-style workflows with a modern UI while keeping familiar school operations: registration IDs, grade-wise exams, subject progression, and reporting.

**Platforms:** Responsive web (desktop + mobile browser). No native apps in scope.

**Roles in scope:** Student · Admin only.  
**Out of scope for design:** Teacher portal, parent portal, public marketing site, certificates, leaderboards, AI question generator, multi-school switcher UI.

---

## 3. Brand & design principles

### 3.1 Brand relationship

| Layer | Role |
|-------|------|
| **Fureinc** | Parent / company brand. Logo: lowercase wordmark with gold accent on the “i”; tagline “BECOME FUTURE READY”. |
| **LevelUp** | Product name shown in-app. Primary UI brand students and admins see day to day. |

Login and chrome should feel like **LevelUp**, with optional quiet Fureinc attribution where appropriate (e.g. footer on login: “by Fureinc”). Do not replace LevelUp with Fureinc in the student exam chrome.

### 3.2 Personality

| Do | Don’t |
|----|--------|
| Calm, institutional, trustworthy | Playful gamification, badges-for-everything |
| Clear under time pressure | Panic-red walls, alarmist copy |
| Modern school SaaS | Consumer social / neon “AI edtech” |
| Focused exam surfaces | Dashboard clutter on the student side |
| Productive admin density | Sparse marketing layouts inside admin tools |

### 3.3 UX principles (required)

1. **One job per screen** — Especially student flows: login, choose subject, answer, finish.
2. **Exam integrity is visible in the UI** — No controls that imply skip, back, or browse-all-questions.
3. **Status over decoration** — Subject/assessment states must be readable in under 2 seconds.
4. **Deliberate destructive / terminal actions** — Submit subject, publish, close, reset restarts, delete → confirm.
5. **Honest empty states** — Every list/table needs a useful empty state with one next action.
6. **Brand as a signal** — On entry screens, **LevelUp** is a hero-level mark, not a tiny nav label.
7. **Accessibility is part of design** — Contrast, focus, touch targets, and non-color status cues are required, not polish.

---

## 4. Users & requirements

### 4.1 Student

**Who:** School students (grades configurable; commonly 5–8). May use shared lab PCs or personal phones/tablets.

**Goals**

| Priority | Goal | Design requirement |
|----------|------|-------------------|
| P0 | Sign in with Registration ID | Single-field focus; fast; errors don’t leak why login failed |
| P0 | See assessment progress by subject | Ordered “subject rounds” with unmistakable states |
| P0 | Take a timed subject attempt | One question UI; timer always visible; answer feels saved |
| P0 | Finish a subject / whole assessment | Clear completion; path to next subject or thank-you |
| P1 | Understand disconnect / restart policy | Plain-language status (paused, start over, restarts left/exhausted) |
| P2 | See notifications | Bell with readable list; non-blocking |

**Hard constraints (UI must not allow)**

- Skip a question  
- Go back to a previous question  
- Edit a previous answer  
- Re-open a completed subject  
- Access another grade’s assessment  
- Self-register / “create account”

### 4.2 Admin

**Who:** School staff operating assessments (single-school MVP UI).

**Goals**

| Priority | Goal | Design requirement |
|----------|------|-------------------|
| P0 | Manage students (CRUD + bulk import) | Searchable table; import CSV/XLSX clearly offered |
| P0 | Build assessments and publish | Nesting: Assessment → subject rounds → questions |
| P0 | Author questions (8 types) | Type-appropriate editors; image types have upload affordance |
| P0 | Monitor results and export | Overview → filters → detail → export |
| P0 | Score subjective answers | Dedicated review queue / scoring UI |
| P1 | Configure grades & subjects | Structured settings, not a junk drawer |
| P1 | Account security (password, 2FA, sessions) | Trustworthy security section |
| P2 | Manage other admin users | List + create + avatar/password affordances |

---

## 5. Information architecture

```text
Student entry
  /login                         Registration ID
  /student                       Dashboard (subject rounds)
  /student/assessment/:id        Live exam
  /student/subject-complete      Between subjects
  /student/complete              Final thank-you

Admin entry
  /admin/login                   Email + password (+ TOTP)
  /admin                         Dashboard
  /admin/students
  /admin/assessments
  /admin/assessments/:id
  /admin/assessments/:id/rounds/:subjectId/questions
  /admin/users
  /admin/reports
  /admin/settings
```

**Admin navigation (exact labels):** Dashboard · Students · Assessments · Users · Reports · Settings  

**Shell rules**

| Surface | Shell |
|---------|--------|
| Student | Compact sticky header only (no sidebar) |
| Admin | Persistent sidebar (~260px) + sticky header; mobile collapses to drawer/sheet |

---

## 6. Domain language (use consistently)

| Term | Meaning | UI usage |
|------|---------|----------|
| Registration ID | Student login identifier | Label fields exactly this way — not “Username” |
| Assessment | Timed exam package for a grade | Draft / Published / Closed |
| Subject round | One subject segment inside an assessment | Ordered; locked until previous completed |
| Attempt | A student’s run of a subject | Start / Resume / Submit |
| Restart | New attempt after voided disconnect (policy-dependent) | Show remaining / exhausted clearly |
| Review queue | Subjective answers needing manual scoring | Admin reports |
| Publish / Close | Make live / end availability | Primary admin lifecycle actions |

**Subject round states (must be designed):**

`locked` · `available` · `in_progress` · `paused` · `completed` · `exhausted`

Each state needs: visual treatment, short label, and (where applicable) a single primary CTA.

---

## 7. End-to-end flows (design must cover)

### 7.1 Student happy path

1. Open student login → enter Registration ID → sign in.  
2. Dashboard shows assessment + ordered subject rounds.  
3. Start first **available** subject → exam screen.  
4. Answer questions one-by-one (autosave).  
5. Submit subject → subject-complete → next available round.  
6. After last subject → final thank-you.

### 7.2 Student edge paths (required frames)

- Login failure (generic error).  
- Another session active → confirm force login / kick.  
- No assessment published → empty dashboard.  
- Timer warn → timer critical → auto-submit messaging.  
- Disconnect outcomes expressed in human language: paused & resume; attempt voided & restart; restarts exhausted (blocked).  
- Scores hidden vs scores shown on completion (both variants).

### 7.3 Admin happy path

1. Admin login (+ optional MFA step).  
2. Settings: ensure grades/subjects exist.  
3. Students: import or create.  
4. Assessments: create → configure rounds/timers → add questions per round → **Publish**.  
5. Reports: monitor, export, score review queue; reset restarts when needed.  
6. Close assessment when window ends.

### 7.4 Admin edge paths

- Empty school (no students / no assessments).  
- Draft vs published confusion prevention.  
- Confirm close assessment / delete / reset restarts.  
- MFA setup and trusted devices.

---

## 8. Screen requirements

For each screen: **must show**, **must support states**, **success criteria**.

### 8.1 Student login

| | Requirement |
|---|-------------|
| Must show | LevelUp wordmark (hero-level), short supporting line, Registration ID field, Sign in CTA |
| Optional | Theme toggle; quiet link to admin login; Fureinc attribution |
| Must not | Signup, social login, password field |
| States | Default, loading, error, force-session confirm |
| Success | Student can authenticate in one glance; brand is unmistakable |

### 8.2 Admin login

| | Requirement |
|---|-------------|
| Must show | LevelUp mark, email, password, Sign in |
| MFA step | Authenticator code; optional “Trust this device” |
| States | Credentials, MFA, loading, error |
| Success | Feels secure and quiet; clearly separate from student entry |

### 8.3 Student dashboard

| | Requirement |
|---|-------------|
| Header | LevelUp, student name, grade, registration ID, notifications, logout |
| Body | Assessment title/instructions summary; ordered subject round list/cards |
| Per round | State badge + one CTA when actionable (Start / Resume) |
| States | Loading, error/retry, no assessment, all completed, mixed round states |
| Success | Student knows exactly what to do next without reading a manual |

### 8.4 Live assessment (highest priority UX)

| | Requirement |
|---|-------------|
| Chrome | Subject name, progress (“Question X of Y”), timer, optional integrity cue (e.g. tab switches) |
| Stage | **Exactly one** question; large readable prompt |
| Answers | Layouts for all MVP types: single MCQ, multi MCQ, true/false, numerical, short text, long text, image MCQ, image selection |
| Actions | Select/enter answer (autosave feedback); deliberate **Submit subject** |
| Must not | Question list that enables jumping; Back to previous; Skip |
| States | Loading, saving, timer ok/warn/critical, submit confirm, disconnect messaging |
| Success | Under time pressure, the student only thinks about the current question |

### 8.5 Subject complete & final complete

| | Requirement |
|---|-------------|
| Subject complete | Confirmation + continue to next subject |
| Final complete | Thank-you / finished state; optional score summary **only** when enabled |
| Success | Feels finished and reassuring; not a blank placeholder |

### 8.6 Admin shell

| | Requirement |
|---|-------------|
| Sidebar | Product mark + nav + user/logout area |
| Header | Context actions area, notifications, theme |
| Mobile | Nav drawer/sheet |
| Success | Every admin page feels like one product |

### 8.7 Admin — Dashboard

KPI overview (e.g. students, active assessments, in-progress attempts, pending reviews) + recent activity. Empty-school friendly.

### 8.8 Admin — Students

Page header with Import + Add. Search/filters. Data table (registration ID, name, grade, status, actions). Pagination. Create/edit sheet. Import flow for CSV/XLSX. Strong empty state.

### 8.9 Admin — Assessments list

List/cards with **Draft / Published / Closed**. Create/edit sheet: name, grade, subject order, timer, shuffle, passing score, max restarts, availability window.

### 8.10 Admin — Assessment detail

Lifecycle actions Publish / Close. Metadata. Ordered rounds with entry to question bank. Nesting must be visually obvious.

### 8.11 Admin — Questions

Breadcrumb: Assessments → Assessment → Subject → Questions. List with type/difficulty/status. Editors per question type; image upload for image types. Empty bank CTA.

### 8.12 Admin — Users

Admin user list; create/edit; avatar; password reset/change affordances.

### 8.13 Admin — Reports

Hierarchy required:

1. Filters + Export  
2. Summary / list  
3. Student detail (drawer or equivalent)  
4. Review queue (manual scoring)  
5. Reset restarts (from student detail, confirmed)

Avoid a single undifferentiated wall of tabs with equal weight.

### 8.14 Admin — Settings

Two clear sections:

- **Security** — password, 2FA setup, sessions, trusted devices  
- **Academic** — grades CRUD; subjects CRUD (order matters)

---

## 9. Visual design requirements

### 9.1 Color (product baseline)

Aligned with current product tokens and Fureinc’s green-forward identity. Gold/yellow may be used sparingly as an accent (CTAs, focus highlights) — **not** as a full purple-or-yellow theme takeover.

| Role | Light reference | Usage |
|------|-----------------|--------|
| Canvas | `#f4f8f6` | App background |
| Ink | `#14211c` | Text |
| Primary | `#17634a` | Primary buttons, key links |
| Primary bright | `#1f7a5c` | Focus / accent |
| Tint | `#e8f3ee` / `#d9ebe3` | Chips, soft selection |
| Surface | `#ffffff` | Cards, sheets |
| Border | `#d7e3dc` | Dividers, inputs |
| Muted text | `#5b6b64` | Secondary copy |
| Warn | `#b45309` | Timer caution |
| Danger | `#b91c1c` | Errors, critical timer, destructive |

Ambient background may use soft dual glows (mint + cool). Light mode is the **primary** deliverable; dark mode is optional second pass using the existing dark green palette.

### 9.2 Typography

- Distinctive, readable sans for UI (avoid a generic “default AI UI” look).  
- Exam question text: comfortable size, generous line-height (Grades 5–8).  
- Clear hierarchy: page title → description → body → meta.  
- Registration IDs and timers use tabular/monospaced figures where helpful.

### 9.3 Layout & components

- Radius: modest (≈6–16px).  
- Shadows: minimal; prefer border + surface.  
- Cards: for interactive units (rounds, KPIs, option groups) — not decorative wrapping.  
- Admin: productive density; Student: more breathing room.  
- Prefer patterns engineering already uses: **page header**, **data table**, **sheet/drawer forms**, **dialogs**, **confirm dialogs**, **badges**, **toasts**.

### 9.4 Motion

- Short, purposeful (nav active state, page enter, timer state change).  
- Completion may use light delight; avoid continuous animation during exams.

### 9.5 Iconography

Simple line icons (Lucide-like). Status should not rely on icon alone — pair with label/color/shape.

---

## 10. Content & UX writing

| Context | Tone |
|---------|------|
| Login / errors | Neutral, short; never explain *why* student login failed |
| Exam | Instructional, calm (“Submit this subject”, “Time remaining”) |
| Disconnect / restarts | Plain language (“Your attempt was reset”, “No restarts left — contact your admin”) |
| Admin | Precise operational language (“Publish assessment”, “Pending review”) |
| Empty states | One sentence + one action |

Avoid slang, emoji-heavy UI, and alarmist exclamation spam.

---

## 11. Responsive & accessibility requirements

| Requirement | Detail |
|-------------|--------|
| Student breakpoints | Design **desktop (≥1280)** and **mobile (~390)** for login, dashboard, exam, completion |
| Admin breakpoints | **Desktop-first**; sidebar collapses on small screens |
| Touch | Primary exam controls ≥ 44×44 px |
| Contrast | Text/icons on primary and option states meet WCAG AA |
| Focus | Visible focus rings on all interactive elements |
| Timer / status | Warn/critical use label + color (not color alone) |
| Motion | Respect reduced-motion where animations are non-essential |
| Keyboard | Admin forms and dialogs must be operable (design for focus order) |

---

## 12. Design priorities

Deliver in this order unless product says otherwise:

1. Brand foundation + student login + admin login  
2. Student dashboard (subject rounds)  
3. Live assessment (all question-type layouts)  
4. Completion screens  
5. Admin shell  
6. Assessments list + detail  
7. Question authoring  
8. Students (table + import)  
9. Reports (hierarchy + review queue)  
10. Settings + admin dashboard  

---

## 13. Deliverables expected from design

Minimum handoff set:

1. **Light-mode frames** for all P0 screens in §8.  
2. **Mobile frames** for all student P0 screens.  
3. **Component inventory** — buttons, inputs, badges/states, table, sheet, dialog, timer chip, empty state.  
4. **Annotated exam rules** — callouts proving no skip/back and timer behavior.  
5. **State matrix** — subject round states + assessment draft/published/closed.  
6. **Redlines or tokens** — colors, type scale, spacing aligned to §9 (or a Figma/Stitch library).  
7. Optional: dark mode for shell + login after light is approved.

Engineering stack for implementation context (not a design constraint beyond feasibility): React, Vite, Tailwind, shadcn/ui, Lucide, Framer Motion.

---

## 14. Acceptance criteria (design review)

Design is accepted when:

- [ ] A new viewer can explain the student path Registration ID → rounds → one-question exam → done from the frames alone.  
- [ ] A new viewer can explain Assessment → rounds → questions → publish → reports from the admin frames alone.  
- [ ] No frame offers skip/back/question-browser for students.  
- [ ] All six subject-round states are visually distinct.  
- [ ] Timer has calm / warn / critical treatments.  
- [ ] LevelUp branding is strong on entry screens; palette matches §9.  
- [ ] Empty, loading, and error states exist for primary lists and student dashboard.  
- [ ] Reports show a clear hierarchy (not equal-weight tab soup).  
- [ ] Out-of-scope portals (teacher/parent/signup) are not introduced.  
- [ ] Mobile student exam remains usable with large options and a persistent timer.

---

## 15. Explicit non-goals

Do **not** design unless product opens a new initiative:

- Teacher or parent experiences  
- Public marketing/pricing landing (beyond optional login branding)  
- Student self-registration  
- Certificates, leaderboards, social sharing  
- Native iOS/Android apps  
- Platform multi-tenant school switcher  
- AI question generation UI  
- Audit log console (data may exist; no MVP UI requirement)

---

## 16. Related documents

| Doc | Use |
|-----|-----|
| [`PRD.md`](./PRD.md) | Functional product requirements |
| [`STITCH-DESIGN-BRIEF.md`](./STITCH-DESIGN-BRIEF.md) | Ready-to-paste generation prompts for Google Stitch |
| [`Configurable Assessment Timer Behaviour.md`](./Configurable%20Assessment%20Timer%20Behaviour.md) | Disconnect / timer policy detail for exam messaging |
| `Fureinc.png` (repo root) | Company logo reference |

---

## 17. One-line brief for kickoff meetings

> Design a calm, forest-green LevelUp assessment UI where students move through locked subject rounds into a distraction-free one-question exam, and admins manage students, nested assessments/questions, and reports — with institutional clarity, not edtech noise.
