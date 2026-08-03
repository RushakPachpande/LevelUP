# Product Requirements Document (PRD)

# Project Name

LevelUp – Intelligent Assessment Platform

Version: 1.0
Status: Draft (MVP)
Author: NGI Platform Team

---

# 1. Overview

LevelUp is a modern online assessment platform designed for conducting secure, scalable, and configurable assessments for school students.

The platform replaces the legacy BrainPulses system while preserving familiar workflows such as Registration ID login, grade-wise assessments, subject progression, and detailed reporting.

The platform must be built from scratch using modern technologies and architecture.

---

# 2. Goals

Primary Goals

- Conduct online assessments
- Grade-wise assessment delivery
- Secure student authentication
- Automatic answer saving
- Resume interrupted assessments
- Detailed analytics
- Modern responsive UI
- Easy administration

Secondary Goals

- Highly configurable assessments
- Institution independent
- Easy future expansion
- Modular architecture

---

# 3. User Roles

## Student

Can

- Login using Registration ID
- Resume assessment
- Attempt assessment
- Submit assessment
- View completion status

Cannot

- Access another grade
- Reattempt completed subject
- Skip questions
- Return to previous question

---

## Admin

Can

- Manage students
- Upload students
- Manage questions
- Configure assessments
- Configure timers
- Publish assessments
- View reports
- Export reports
- Monitor ongoing assessments

---

# 4. Authentication

Student Login

Input

Registration ID

Validation

- Registration ID exists
- Student is active
- Assessment is available

Successful Login

Load

Student Profile

Current Progress

Next Pending Subject

Failed Login

Show error

Do not disclose reason

---

# 5. Assessment Flow

Student Login

↓

Dashboard

↓

Resume OR Start Assessment

↓

English

↓

Submit

↓

Math

↓

Submit

↓

Science

↓

Submit

↓

Social Science

↓

Submit

↓

Assessment Complete

↓

Thank You Screen

---

# 6. Assessment Rules

Subjects

English

Mathematics

Science

Social Science

Rules

- Fixed order
- One attempt only
- Cannot reopen completed subjects
- Resume allowed
- Questions displayed one at a time
- Auto-save every answer
- Auto-submit on timeout

---

# 7. Question Types

Supported

Single Correct MCQ

Multiple Correct MCQ

True/False

Numerical

Short Text

Long Text

Image MCQ

Image Selection

Future Ready

Audio

Video

Drag Drop

Match the Following

Ordering

Fill in Blanks

Coding

---

# 8. Question Behaviour

Question appears individually.

Student may

Answer

Submit

Move Next

Student may NOT

Skip

Go Back

Edit Previous Answer

---

# 9. Timer

Each subject has independent timer.

Default

60 Minutes

Configurable

Admin configurable

Behaviour

Countdown visible

5-minute warning

Auto-submit

Stop immediately after submission

---

# 10. Autosave

Every submitted answer is immediately stored.

Store

Answer

Timestamp

Question Time

Session

Browser

Device

Network State

If browser closes

Resume automatically.

---

# 11. Resume Logic

Student logs in again.

System restores

Current Subject

Current Question

Remaining Timer

Previous Responses

Resume without data loss.

---

# 12. Question Randomization

Shuffle Question Order

Yes

Shuffle Options

Yes

Subject Order

No

---

# 13. Student Dashboard

Display

Student Name

Grade

Current Assessment

Completed Subjects

Pending Subjects

Resume Button

Assessment Status

---

# 14. Admin Dashboard

Dashboard Cards

Students

Questions

Assessments

Active Sessions

Completion %

Average Score

Average Time

Recent Activity

---

# 15. Student Management

Features

Import Excel

Import CSV

Edit Student

Deactivate Student

Delete Student

Search Student

Filter by Grade

---

# 16. Question Bank

Each Question Contains

Question ID

Grade

Subject

Difficulty

Question Type

Question Text

Image

Options

Correct Answer

Explanation

Tags

Status

Created By

Updated At

---

# 17. Assessment Configuration

Admin Configures

Questions Per Subject

Timer

Warning Timer

Assessment Dates

Question Shuffle

Option Shuffle

Passing Score

Instructions

Assessment Visibility

---

# 18. Analytics

Track

Student

Grade

Subject

Question

Selected Answer

Correct Answer

Submission Time

Time Per Question

Subject Duration

Total Duration

Accuracy

Completion %

Auto Submit

Manual Submit

Browser

Device

IP Address

---

# 19. Reports

Student Report

Grade Report

School Report

Assessment Report

Question Report

Exports

CSV

Excel

PDF (Future)

---

# 20. Notifications

Student

Assessment Started

Assessment Submitted

Assessment Completed

Admin

Assessment Published

Assessment Closed

---

# 21. Admin Screens

Dashboard

Students

Questions

Question Import

Assessments

Reports

Settings

Profile

Audit Logs

---

# 22. Student Screens

Login

Dashboard

Instructions

Assessment

Subject Completion

Assessment Completion

---

# 23. Business Rules

Registration ID is unique.

Students only access assigned grade.

One attempt per subject.

Completed subjects locked.

Questions cannot be revisited.

Every answer saved instantly.

Timer never pauses.

Resume always starts from next unanswered question.

---

# 24. Non Functional Requirements

Performance

Support 10,000 concurrent students.

Page load below 2 seconds.

API response below 500ms.

Availability

99.9%

Responsive

Desktop

Tablet

Mobile

Security

HTTPS

Encrypted Storage

JWT Session

Rate Limiting

Audit Logs

Scalability

Stateless Backend

Horizontal Scaling

Cloud Ready

---

# 25. Suggested Tech Stack

Frontend

React

Vite

TypeScript

TailwindCSS

shadcn/ui

Backend

Supabase

PostgreSQL

Storage

Supabase Storage

Authentication

Custom Registration ID Authentication

Deployment

Docker

Hostinger VPS

---

# 26. MVP Scope

Included

Registration Login

Student Dashboard

Admin Dashboard

Question Bank

Assessment Engine

Timer

Autosave

Resume

Reports

CSV Export

Excluded

AI Question Generator

Teacher Portal

Parent Portal

Certificates

Leaderboard

Offline Mode

Mobile App

---

# 27. Success Criteria

Student completes assessment without data loss.

Assessment resumes after interruption.

Reports generated correctly.

Question randomization works.

Admin can configure assessments without code changes.

Platform supports multiple grades and institutions.

---

# 28. Future Roadmap

Adaptive Assessments

Negative Marking

Question Pools

AI Analytics

AI Proctoring

Parent Dashboard

Teacher Dashboard

Certificates

Ranking

Multilingual Support

Mobile Applications