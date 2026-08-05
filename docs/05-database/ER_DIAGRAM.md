# ER Diagram

Generated from `api/prisma/schema.prisma` relations and FK `onDelete` behavior from migrations/`schema.prisma`.

Related: [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) · [RELATIONSHIPS.md](./RELATIONSHIPS.md)

---

## 1. Full ER (Mermaid)

```mermaid
erDiagram
  schools ||--o{ grades : "has"
  schools ||--o{ subjects : "has"
  schools ||--o{ users : "optional"
  schools ||--o{ students : "has"
  schools ||--o{ questions : "has"
  schools ||--o{ assessments : "has"
  schools ||--o{ notifications : "has"
  schools ||--o{ audit_logs : "optional"

  grades ||--o{ students : "enrolled"
  grades ||--o{ questions : "scoped"
  grades ||--o{ assessments : "scoped"

  subjects ||--o{ questions : "scoped"
  subjects ||--o{ assessment_subjects : "linked"
  subjects ||--o{ subject_attempts : "attempted"

  assessments ||--o{ assessment_subjects : "contains"
  assessments ||--o{ subject_attempts : "has"

  students ||--o{ subject_attempts : "takes"
  students ||--o{ auth_sessions : "sessions"

  users ||--o{ auth_sessions : "sessions"
  users ||--o{ trusted_devices : "devices"
  users ||--o{ audit_logs : "optional"

  subject_attempts ||--o{ attempt_responses : "answers"
  questions ||--o{ attempt_responses : "answered_as"

  schools {
    string id PK
    string name
    string code UK
    boolean is_active
  }

  users {
    string id PK
    string email UK
    Role role
    string school_id FK
    int session_version
    boolean totp_enabled
  }

  students {
    string id PK
    string school_id FK
    string registration_id
    string grade_id FK
    StudentAssessmentStatus status
    int session_version
  }

  assessments {
    string id PK
    string school_id FK
    string grade_id FK
    AssessmentStatus status
    int timer_minutes
  }

  subject_attempts {
    string id PK
    string student_id FK
    string assessment_id FK
    string subject_id FK
    AttemptStatus status
    datetime deadline_at
  }

  attempt_responses {
    string id PK
    string attempt_id FK
    string question_id FK
    boolean needs_review
  }

  auth_sessions {
    string id PK
    string user_id FK
    string student_id FK
    string refresh_token_hash UK
    string family_id
  }

  trusted_devices {
    string id PK
    string user_id FK
    string token_hash UK
  }
```

---

## 2. Auth subgraph

```mermaid
erDiagram
  users ||--o{ auth_sessions : "userId CASCADE"
  students ||--o{ auth_sessions : "studentId CASCADE"
  users ||--o{ trusted_devices : "userId CASCADE"
```

A session row has either `user_id` or `student_id` in practice (login paths set one). Schema allows both nullable; no DB CHECK enforcing XOR.

---

## 3. Assessment attempt subgraph

```mermaid
erDiagram
  assessments ||--o{ assessment_subjects : "CASCADE delete"
  subjects ||--o{ assessment_subjects : "RESTRICT"
  assessments ||--o{ subject_attempts : "RESTRICT"
  students ||--o{ subject_attempts : "RESTRICT"
  subjects ||--o{ subject_attempts : "RESTRICT"
  subject_attempts ||--o{ attempt_responses : "CASCADE delete"
  questions ||--o{ attempt_responses : "RESTRICT"
```

---

## 4. Dropped historical entities (migrations)

These existed then removed; **not** in current `schema.prisma`:

| Entity / columns | Removed in |
|------------------|------------|
| `Difficulty` enum + `questions.difficulty` | `20260805010000_drop_question_difficulty` |
| `subject_attempt_restarts` table | `20260805020000_simplify_attempt_session` |
| `assessments.max_restarts` | same |
| `subject_attempts.paused_at`, `remaining_ms`, `tab_switch_count`, `last_heartbeat` | same |

See [MIGRATIONS.md](./MIGRATIONS.md).
