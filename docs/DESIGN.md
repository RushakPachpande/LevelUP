---
name: LevelUp Institutional
colors:
  primary: "#17634a"
  secondary: "#e8f3ee"
  surface: "#f4f8f6"
  on-surface: "#14211c"
  accent: "#c9a227"
  error: "#b91c1c"
  warn: "#b45309"
typography:
  body-md:
    fontFamily: DM Sans
    fontSize: 16px
    fontWeight: 400
rounded:
  md: 8px
---

# Design System

## Overview
A calm, institutional light interface for LevelUp — a school assessment platform by Fureinc.
Forest-green brand, soft mint canvas, low visual noise. Student exam UI prioritizes focus; admin UI prioritizes productive density.

## Colors
- **Primary** (#17634a): CTAs, active nav, key interactive elements
- **Secondary** (#e8f3ee): Soft chips, selected rows, supporting surfaces
- **Surface** (#f4f8f6): Page backgrounds (mint canvas with optional soft ambient glow)
- **On-surface** (#14211c): Primary text
- **Accent** (#c9a227): Sparse Fureinc gold — highlights only, never the full theme
- **Error** (#b91c1c): Validation errors, destructive actions, critical timer
- **Warn** (#b45309): Timer caution, non-blocking alerts
- **Card** (#ffffff): Elevated content surfaces; borders use #d7e3dc

## Typography
- **Headlines / brand**: Distinctive sans (e.g. DM Sans or similar), semi-bold — “LevelUp” is a hero-level mark on login
- **Body**: Same family, regular, 14–16px; exam questions use comfortable size and generous line-height (Grades 5–8)
- **Labels**: Medium, 12px; section labels may be uppercase with wider tracking (Fureinc tagline style)
- **Timers / IDs**: Tabular figures where possible

## Components
- **Buttons**: Rounded (8px); primary uses forest-green fill; one primary CTA per view
- **Inputs**: 1px border (#d7e3dc), white or muted fill, clear focus ring (#1f7a5c)
- **Cards**: No heavy elevation — border + white surface; use for interactive units (subject rounds, options), not decoration
- **Badges**: Draft / Published / Closed and subject states (locked, available, in progress, paused, completed, exhausted)
- **Timer chip**: Calm → warn → critical; label + color (never color alone)
- **Admin shell**: ~260px sidebar + sticky header; student shell is header-only (no sidebar)
- **Sheets / dialogs**: Side sheets for create/edit; confirm dialogs for submit, publish, close, delete

## Do's and Don'ts
- Do keep LevelUp branding strong on entry screens; optional quiet “by Fureinc” attribution on login only
- Do design exam screens with exactly one question — no skip, no back, no question browser
- Do use primary green sparingly for the most important action on each screen
- Do give every table/list an honest empty state with one next action
- Don't use purple AI gradients, neon gamification, or consumer-edtech playfulness
- Don't mix heavy multi-layer shadows with flat bordered cards in the same view
- Don't invent teacher, parent, or signup flows — student + admin only
- Do maintain WCAG AA contrast; touch targets ≥ 44px on student mobile
