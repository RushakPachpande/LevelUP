# Cursor Composer Prompt – LevelUP Architecture Refactor & Feature Enhancements

## Role
You are working on an existing production-ready codebase. Refactor it instead of rebuilding it.

## Objectives
1. Split the current frontend into two independent frontend projects:
   - levelup-client (Student)
   - levelup-admin (Admin)
2. Keep the existing backend as the single API.
3. Implement server-side session management.
4. Enhance reporting.

## Critical Token Optimization
- DO NOT recreate the Admin frontend.
- MOVE/COPY the existing admin pages, components, layouts, routes, utilities and assets into the new `levelup-admin` project.
- Modify imports, routing and configuration only where required.
- Reuse existing code wherever possible.
- Avoid generating duplicate files or redundant implementations.

## Architecture
levelup-client -> API
levelup-admin -> API
levelup-api -> Prisma -> PostgreSQL

The frontends are presentation layers only.

Never:
- access Prisma
- access PostgreSQL
- implement business logic
- calculate scores
- enforce permissions
- decide assessment flow

Everything must happen in the API.

## Backend Responsibilities
Authentication, Authorization, Sessions, Assessment Engine, Scoring, Reporting, Validation, Database, Storage, Business Rules.

## Session Management
Create persistent sessions with:
sessionId, userId, role, browser, OS, IP, loginTime, lastActivity, status.

Statuses:
ACTIVE
REVOKED
EXPIRED

On login:
- If ACTIVE session exists, return a response indicating an existing session.
- Frontend shows a confirmation dialog.
- If confirmed, revoke the old session, invalidate it, create a new session and return fresh authentication.
- Every protected request validates both JWT and session status.
- REVOKED sessions immediately receive 401 SESSION_REVOKED and must be logged out.

## Reporting
Generate exports containing:
- Student details
- Registration ID
- School
- Grade
- Subject
- Assessment start/end date-time in IST
- Total duration
- Browser, Device, IP

For every question dynamically generate:
Question Text
Student Answer
Correct Answer
Time Taken (seconds)

Support 40+ questions without hardcoding limits.

## Refactoring Rules
Prefer:
Move
Rename
Reuse
Refactor

Avoid:
Rewrite
Duplicate
Delete working code
Generate unnecessary files

## Deliverables
1. Create levelup-client.
2. Create levelup-admin.
3. Move admin implementation into levelup-admin.
4. Remove admin code from student frontend.
5. Update routing/imports.
6. Keep one backend.
7. Implement session management.
8. Implement enhanced reporting.
