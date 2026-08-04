# LevelUp — Design Brief for Google Stitch

> **Canonical requirements:** [`DESIGN-REQUIREMENTS.md`](./DESIGN-REQUIREMENTS.md) — what any designer must deliver.  
> **This file:** copy-paste prompts tuned for [Google Stitch](https://stitch.withgoogle.com/) (or similar design agents). Keep designs aligned with **current product scope** (student + admin only).

**Product:** LevelUp — Intelligent online assessment platform for schools  
**Audience for designs:** Engineering (Vite + React + Tailwind + shadcn) will implement; designs should be production-ready, not marketing mockups only  
**Status:** MVP exists and is functional; this brief is for **visual/UX elevation**, consistency, and clearer exam-mode UX  

---

## 1. How to use this with Stitch

1. Start a Stitch project named **LevelUp**.
2. Paste **§2 Product one-liner** + **§4 Visual system** into the project brief / first prompt.
3. Generate screens in the **priority order** in §8 (one screen or closely related pair per prompt).
4. For each screen, copy the matching **prompt block** from §9.
5. Ask Stitch for **desktop (1280+)** and **mobile (390)** variants of student-facing and login screens; admin can be **desktop-first** with a responsive sidebar collapse.
6. Prefer **light mode** as the primary deliverable; optionally add dark mode after light is settled.
7. Do **not** invent teacher, parent, or public signup flows unless explicitly asked.

---

## 2. Product one-liner

**LevelUp** is a calm, institutional school assessment app. Students sign in with a **Registration ID**, take **timed, subject-sequenced** exams (one question at a time, no skip/back), and finish with a clear completion state. Admins manage students, build assessments and question banks, publish windows, and review results — without clutter or consumer-edtech playfulness.

---

## 3. Users & jobs to be done

### Student

| Job | UX implication |
|-----|----------------|
| Sign in quickly with Registration ID | Minimal login; clear error without leaking why it failed |
| See which subjects are locked / available / in progress / done | Dashboard = progress map of “subject rounds” |
| Focus on one question under time pressure | Exam UI is quiet, timer-visible, low distraction |
| Survive disconnects / resume per school policy | Status messages for paused / restart / exhausted — not jargon |
| Know they finished | Completion should feel finished, not empty |

**Cannot:** skip questions, go back, reattempt a completed subject, access other grades, self-register.

### Admin

| Job | UX implication |
|-----|----------------|
| Import & manage students | Dense table + search/filter + import affordance |
| Configure grades/subjects | Settings as structured config, not a dumping ground |
| Create assessment → add per-subject questions → publish | Clear nesting: Assessment → Round (subject) → Questions |
| Monitor & export results; score subjective answers | Reports: overview first, drill-down second, review queue visible |
| Secure account (password, optional 2FA, sessions) | Settings security section feels trustworthy |

**Cannot:** take student assessments. No teacher/parent portals in MVP.

---

## 4. Visual system (give this to Stitch every time)

### Brand personality

- **Calm, institutional, trustworthy** — exam centre meets modern SaaS admin.
- Not playful gamification, not neon edtech, not purple AI gradients.
- Brand name **LevelUp** should read as a clear product mark (wordmark), not a tiny nav label on marketing surfaces.

### Color (light — primary)

| Token | Hex | Use |
|-------|-----|-----|
| Background | `#f4f8f6` | App canvas; soft mint |
| Foreground / ink | `#14211c` | Body text |
| Primary | `#17634a` | Buttons, key actions, links |
| Primary bright | `#1f7a5c` | Focus rings, accents |
| Primary deep | `#114c39` | Hover / emphasis |
| Secondary / tint | `#e8f3ee` | Soft chips, selected rows |
| Accent surface | `#d9ebe3` | Subtle highlights |
| Card | `#ffffff` | Surfaces |
| Border | `#d7e3dc` | Dividers, inputs |
| Muted text | `#5b6b64` | Secondary copy |
| Warn | `#b45309` | Timer warning, caution |
| Danger | `#b91c1c` | Errors, destructive, critical timer |
| Soft glow A | `#d5ebe3` | Ambient background glow |
| Soft glow B | `#e7eefc` | Second ambient glow (cool counterbalance) |

Optional dark: charcoal greens (`#0f1714` bg, `#3dba8c` primary) — secondary pass only.

### Typography

- Prefer a distinctive but readable pair (avoid Inter / Roboto / Arial as the hero look).
- **Display / brand:** slightly geometric or humanist sans for “LevelUp” and page titles.
- **UI / body:** highly legible sans for forms, tables, exam questions (students may be Grades 5–8).
- Exam question text: **comfortable size**, generous line-height; options easy to tap.

### Layout & density

- **Student:** airy, focused, one primary action. Compact sticky header (brand + student identity). No sidebar.
- **Admin:** productive density — sidebar (~260px) + sticky top bar; content uses page title, short description, primary actions top-right.
- Soft ambient background (subtle dual radial glows), not flat white-only and not heavy illustration wallpaper.
- Corner radius: modest (`~6–16px`). Avoid pill overload and multi-layer drop shadows.
- Cards: use for **interactive units** (subject round, KPI, question option groups). Avoid card-for-card’s-sake dashboards.

### Iconography & motion

- Simple line icons (Lucide-like).
- Motion: short, purposeful — active nav pill, page enter, timer state change. No confetti spam unless completion screen intentionally celebrates lightly.

### Accessibility

- Strong contrast on primary buttons and exam options.
- Timer warn/critical must not rely on color alone (label + tone).
- Touch targets ≥ 44px on student mobile.

---

## 5. Information architecture

```text
/login                          Student Registration ID
/admin/login                    Admin email + password (+ TOTP step)

/student                        Student dashboard (subject rounds)
/student/assessment/:id         Live exam (one question)
/student/subject-complete       Between subjects
/student/complete               All done thank-you

/admin                          KPI dashboard
/admin/students                 Students CRUD + import
/admin/assessments              Assessment list
/admin/assessments/:id          Assessment detail (publish/close, rounds)
/admin/assessments/:id/rounds/:subjectId/questions
                                Question bank for that round
/admin/users                    Admin users
/admin/reports                  Reports + review queue + export
/admin/settings                 Security, grades, subjects
```

**Admin nav labels:** Dashboard · Students · Assessments · Users · Reports · Settings  

**Domain language (use exactly):**

- Registration ID (not “username”)
- Subject rounds / subjects (ordered sequence inside an assessment)
- Assessment (draft → published → closed)
- Attempt / resume / submit
- Restart limit / restarts exhausted (when timer policy voids an attempt)
- Review queue (subjective answers needing manual score)

**Question types to design for:** Single choice · Multiple choice · True/False · Numerical · Short text · Long text · Image MCQ · Image selection  

---

## 6. Key UX rules (non-negotiable)

### Student exam

1. **One question at a time** — no question list sidebar that invites skipping.
2. **No back / no skip** — UI must not suggest previous/next question browsing.
3. **Autosave** — answering should feel saved (subtle confirmation, not modal spam).
4. **Timer always visible** — calm → warn → critical visual states.
5. **Progress** — “Question 4 of 20” (or equivalent), not a clickable map.
6. **Proctoring cues** (if shown): tab-switch count should be honest but not panic-inducing until critical.
7. **Sequential subjects** — locked rounds look locked; available is the clear CTA; completed is settled.

### Admin

1. **Assessment nesting is sacred:** Assessment → subjects/rounds → questions. Don’t flatten into one mega-form.
2. **Publish is a deliberate action** — draft vs live should be unmistakable.
3. **Tables need empty states** with a single clear next action (e.g. “Import students”).
4. **Destructive actions** use confirm dialogs (close assessment, reset restarts, delete).
5. **Reports:** overview KPIs → filterable lists → student detail drawer → review queue; don’t put everything on one endless scroll without hierarchy.

### Auth

- No public marketing landing required for MVP, but login pages should feel **branded** (LevelUp as hero-level mark + short supporting line + form).
- Student and admin logins are **separate entry points** — don’t merge into one confusing chooser unless designing an optional shared gateway.

---

## 7. Screen inventory & states

| Screen | Must-have states |
|--------|------------------|
| Student login | Default, loading, error (generic), force-logout other session confirm |
| Admin login | Credentials, MFA code step, remember device, error |
| Student dashboard | Loading, no published assessment, rounds: locked / available / in_progress / paused / completed / exhausted |
| Live assessment | Loading question, answering, saving, timer warn/critical, submit subject confirm, disconnected/resume messaging |
| Subject complete | Continue to next / all subjects done path |
| Final complete | Thank-you; optional score only if “show scores” is on — design both |
| Admin dashboard | KPIs + recent activity; empty school |
| Students | Empty, populated table, import modal/sheet, create/edit sheet |
| Assessments list | Empty, draft/published/closed badges, create sheet |
| Assessment detail | Rounds list, publish/close, link into questions |
| Questions | Empty bank, list, create/edit by type (MCQ vs text vs image) |
| Users | Admin list, invite/create, avatar |
| Reports | Tabs/sections, student drawer, review queue scoring, export |
| Settings | 2FA setup, sessions/devices, grades & subjects CRUD |

---

## 8. Generation priority (recommended order)

1. **Visual identity + student login + admin login** (brand foundation)
2. **Student dashboard** (subject rounds)
3. **Live assessment** (highest UX risk — focus & timer)
4. **Completion screens** (subject + final)
5. **Admin shell** (sidebar + header pattern)
6. **Assessments list + assessment detail**
7. **Question authoring** (complex; multiple question-type layouts)
8. **Students** (table + import)
9. **Reports** (information hierarchy)
10. **Settings** (security + academic config)
11. **Admin dashboard** (KPI polish)

---

## 9. Copy-paste Stitch prompts

Replace or append §4 Visual system if the project brief already includes it.

### 9.1 Student login

```text
Design a desktop and mobile login screen for LevelUp, a school assessment platform.
Brand: LevelUp as a strong wordmark (hero-level, not tiny nav text). Short supporting line: “Sign in with your Registration ID to start your assessment.”
Single focused form: Registration ID field + primary Sign in button. Optional subtle theme toggle.
Visual system: forest green primary #17634a, mint background #f4f8f6, soft dual ambient glows, white form surface, calm institutional SaaS — not purple, not playful gamification, not newspaper layout.
Show a secondary state: error message that is clear but does not explain why login failed.
No signup link. No social login. Footer tiny link style optional “Admin sign in” text link only.
```

### 9.2 Admin login

```text
Design LevelUp admin login (desktop + mobile). Same forest-green / mint institutional brand.
Email + password, primary Sign in. Second screen/step in the same visual family: Authenticator code (TOTP) with optional “Trust this device” checkbox.
Professional, secure, quiet. LevelUp wordmark prominent. No marketing clutter.
```

### 9.3 Student dashboard

```text
Design the LevelUp student home after login.
Sticky compact header: LevelUp wordmark, student name, grade, registration ID, notifications bell, logout, theme toggle. No sidebar.
Main content: assessment title + short status, then a vertical or grid sequence of “subject round” cards: English → Math → Science → Social Science.
Each round shows one status: Locked, Available (primary CTA Start), In progress (Resume), Paused, Completed, or Restarts exhausted.
Calm mint background, forest green accents, clear hierarchy, Grades 5–8 readability. Mobile-friendly stacking.
Empty state: no assessment available right now — reassuring, not alarming.
```

### 9.4 Live assessment (exam mode)

```text
Design LevelUp’s live exam screen — the most important student UI.
Layout: sticky top bar with subject name, progress “Question 4 of 20”, prominent timer with calm / warn / critical styles, subtle tab-switch indicator.
Main stage: ONE question only. Large readable prompt. Answer UI varies — show variants or frames for: single MCQ options, multi-select MCQ, true/false, numerical input, short text, long text, image-based options.
Primary actions: Save/Select feels immediate; final “Submit subject” is deliberate and harder to mis-tap. No back to previous question. No question navigator that allows skipping.
Distraction-free, high contrast options, generous tap targets on mobile. Institutional calm under time pressure — not arcade, not dark cyber UI.
Include a confirm dialog design for submitting the subject.
```

### 9.5 Completion screens

```text
Design two LevelUp completion screens in the same brand system:
1) Subject completed — “You’ve finished this subject” + Continue to next subject CTA.
2) Assessment complete — thank-you, clear finished state. Optional variant with score summary when scores are shown to students; default variant without scores.
Keep them meaningful and warm but restrained — light motion-friendly composition, not empty gray placeholders and not firework spam.
```

### 9.6 Admin app shell

```text
Design LevelUp admin application shell (desktop).
Left sidebar ~260px: LevelUp mark, nav items Dashboard, Students, Assessments, Users, Reports, Settings with clear active state. Bottom/user area: admin avatar, name, logout.
Top sticky header: page context, notifications, theme toggle.
Content canvas on mint/soft background. Mobile: sidebar becomes a sheet/drawer.
Forest green primary, productive density, shadcn-like clean components, no purple gradients.
```

### 9.7 Admin — Students

```text
Design LevelUp admin Students page using the admin shell.
Page header: title “Students”, short description, actions Import and Add student.
Filter/search row. Data table: registration ID, name, grade, status, actions. Pagination.
Empty state with Import CTA. Side sheet or dialog for create/edit student. Import flow affordance for CSV/XLSX.
Dense but readable; institutional green theme.
```

### 9.8 Admin — Assessments list & detail

```text
Design two LevelUp admin screens:
1) Assessments list — cards or table with status badges Draft / Published / Closed, grade, date window, Create assessment action. Create/edit in a side sheet: name, grade, subjects order, timer, shuffle, passing score, max restarts, window dates.
2) Assessment detail — header with Publish / Close, metadata, ordered subject rounds each linking to “Manage questions”. Make nesting obvious: this assessment contains rounds; rounds contain questions.
```

### 9.9 Admin — Question authoring

```text
Design LevelUp question bank for one assessment subject round.
Header breadcrumb: Assessments / [Assessment] / [Subject] / Questions.
Add question; list with type badge, difficulty, status. Editor supports types: single MCQ, multiple MCQ, true/false, numerical, short text, long text, image MCQ, image selection — show the MCQ editor and the long-text editor as primary frames; note image upload zone for image types.
Clear, form-dense, error-proof. Avoid tiny unreadable option rows.
```

### 9.10 Admin — Reports

```text
Design LevelUp Reports with clear information hierarchy.
Top: filter bar (assessment, grade, status) + Export.
KPI or summary strip. Tab or segment structure for overview list vs review queue.
Student detail as a drawer: progress per subject, scores, restart reset action.
Review queue: subjective answers needing manual scoring with score input + save.
Powerful but scannable — reduce tab chaos; one job per section.
```

### 9.11 Admin — Settings & dashboard

```text
Design LevelUp Settings and Admin Dashboard.
Settings sections: Security (password, 2FA setup, active sessions, trusted devices); Academic (grades list CRUD, subjects list CRUD with reorder cue).
Dashboard: few KPI tiles (students, active assessments, attempts in progress, pending review) + recent activity list. Empty-school friendly. Same admin shell and green mint system.
```

---

## 10. Component checklist (for consistency across Stitch frames)

- Button: primary / secondary / ghost / destructive  
- Input, select, textarea, checkbox  
- Badge: draft / published / closed / locked / available / completed / warn  
- Card, KPI tile  
- Data table + empty state  
- Sheet (drawer form), dialog, confirm dialog  
- Tabs / segment control  
- Timer chip (ok / warn / critical)  
- Progress text (not a skippable question map)  
- Notification bell popover  
- Avatar + user menu  
- Sidebar nav + mobile nav sheet  
- Toasts (success / error) — style reference only  

---

## 11. Out of scope (do not design unless requested)

- Teacher portal / classroom tools  
- Parent portal  
- Public marketing landing with pricing (optional later)  
- Student self-registration  
- Certificates, leaderboards, social share  
- Native mobile apps  
- Multi-school super-admin switcher (schema-ready; UI still single-school)  
- AI question generator  
- Audit log viewer (data exists; no UI yet — optional future screen)  

---

## 12. Handoff notes for engineering

- Implementation stack: **React + Vite + Tailwind v4 + shadcn (new-york) + Lucide + Framer Motion**.
- Existing tokens live in `web/src/index.css` — prefer aligning Stitch output to those hex values.
- Routes live in `web/src/App.tsx`; student shell ≠ admin shell.
- Prefer designs that map to **page + sheet/dialog** patterns already used in admin.
- Deliverables useful to eng: full-page frames, key component close-ups, light-mode desktop + student mobile.

---

## 13. Success criteria for a Stitch pass

A good design pack lets someone unfamiliar with the codebase immediately see:

1. How a student goes from Registration ID → rounds → one-question exam → done.  
2. How an admin goes from create assessment → questions → publish → reports.  
3. A cohesive LevelUp look (forest green / mint, calm, institutional) across all frames.  
4. Exam UX that respects no-skip / no-back and timer urgency without panic clutter.  

When those four are true, engineering can focus on logic and API while implementing the visual system with confidence.
`}