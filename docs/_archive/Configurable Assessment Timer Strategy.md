# Feature Specification: Configurable Assessment Timer Strategy

> **Superseded:** LevelUp no longer uses `TIMER_FUNCTION`, heartbeat, or restart quotas. Incomplete exits discard the attempt; deadline auto-submit remains. See the root `README.md`.

## Objective

Redesign the assessment timer architecture so that **the backend is always the source of truth** for assessment sessions and timer state.

The timer behaviour **must not be hardcoded**. Instead, it should be configurable through an environment variable, allowing different deployments to choose the desired behaviour without changing application code.

The implementation must be production-ready, scalable, fault tolerant, and capable of supporting thousands of concurrent assessment sessions.

---

# Design Principles

The following principles must always apply, regardless of the configured timer strategy.

## 1. Backend is the Source of Truth

The frontend must **never** determine whether an assessment has expired.

The frontend is only responsible for:

- Displaying the timer.
- Sending heartbeat events.
- Displaying warnings.
- Synchronizing with the backend.

The backend must always determine:

- Remaining time
- Assessment status
- Whether submission is allowed
- Whether the timer is paused
- Whether the assessment has expired
- Whether the assessment should resume
- Whether the assessment should restart

---

## 2. Assessment Session

Each assessment attempt should create a dedicated **Assessment Session**.

Do **not** rely on client-side state for tracking assessment progress.

Every session should persist in the database.

Suggested fields:

```text
AssessmentSession

id
studentId
assessmentId

status
ACTIVE
PAUSED
COMPLETED
AUTO_SUBMITTED
VOIDED

timerStrategy

remainingSeconds

startedAt
lastHeartbeat
pausedAt
submittedAt

restartCount

currentQuestion

answers

autoSubmitted

createdAt
updatedAt
```

The exact schema may differ depending on the ORM/database, but all equivalent information must be stored.

---

# Heartbeat System

## Purpose

Browsers cannot reliably notify the server when they close.

Events such as:

- beforeunload
- unload
- visibilitychange

are unreliable and must **not** be used as the primary mechanism for determining whether the student has exited.

Instead, implement a **heartbeat-based architecture**.

---

## Frontend

While an assessment is active:

Send a heartbeat request every **20 seconds**.

Example:

```
POST /assessment/heartbeat
```

Payload:

```json
{
    "sessionId": "...",
    "assessmentId": "...",
    "studentId": "..."
}
```

---

## Backend

Every heartbeat should update:

```
lastHeartbeat = currentTimestamp
```

Nothing else.

Do not reset timers.

Do not change progress.

Only update the heartbeat timestamp.

---

## Detecting Disconnects

If no heartbeat is received for approximately **45 seconds**, consider the student disconnected.

The exact timeout may be configurable.

At this point, execute the configured timer strategy.

---

# Environment Configuration

Add the following environment variable.

```env
TIMER_FUNCTION=start-over
```

Supported values:

```
pause-timer
start-over
none
```

If omitted, the application must default to:

```env
TIMER_FUNCTION=start-over
```

---

# Strategy 1 — pause-timer

## Purpose

This strategy is suitable for:

- Learning Management Systems
- Internal training
- Practice tests
- Certification platforms
- Courses

where network interruptions should not unfairly penalize students.

---

## Behaviour

When a disconnect is detected:

- Pause the assessment.
- Stop deducting time.
- Save the remaining time.
- Save the assessment progress.
- Save answered questions.
- Save the current question.
- Mark the session as:

```
PAUSED
```

---

## Resume

When the student returns:

Resume exactly where they left off.

This includes:

- Remaining time
- Current question
- Locked questions
- Navigation state
- Answers
- Progress

No information should be lost.

---

## Example

Assessment Duration:

```
60 minutes
```

Student spends:

```
18 minutes
```

Remaining:

```
42 minutes
```

Student disconnects.

Returns after:

```
3 hours
```

Assessment resumes with:

```
42 minutes remaining.
```

---

# Strategy 2 — start-over (Default)

## Purpose

This strategy treats every unexpected disconnect as an abandoned attempt.

This is the default behaviour.

---

## Behaviour

When a disconnect is detected:

- Void the current attempt.
- Delete all answers.
- Reset question progress.
- Reset navigation.
- Reset timer.
- Create a fresh assessment state.

Increment:

```
restartCount
```

---

## Restart Limit

The restart limit must be configurable per assessment.

During assessment creation, administrators should be able to choose:

- Unlimited restarts
- Disabled
- Limited (custom number)

Examples:

```
1

3

5

10

Unlimited
```

---

## Behaviour

Suppose:

```
Maximum Restarts = 5
```

Student:

Attempt 1

disconnect

↓

Restart Count = 1

Attempt 2

disconnect

↓

Restart Count = 2

...

Restart Count = 5

↓

Further attempts denied.

---

## Reporting

Store:

- Restart Count
- Restart Limit
- Restart History
- Whether the student exhausted the limit

Include these values in reports.

---

# Strategy 3 — none

## Purpose

This behaves like traditional examination software.

Disconnecting has no effect.

---

## Behaviour

Timer continues running on the backend.

Student disconnects.

Backend keeps counting.

When time expires:

Automatically submit the assessment.

Mark:

```
AUTO_SUBMITTED
```

Generate reports normally.

---

## Example

Assessment:

```
60 minutes
```

Student disconnects after:

```
20 minutes
```

Returns:

```
50 minutes later
```

Backend has already auto-submitted.

Student cannot continue.

---

# Timer Calculation

Do **not** decrement timers inside the database every second.

Instead, store:

```
remainingSeconds
```

or an equivalent timestamp-based representation.

Only update the stored timer when required:

- Pause
- Resume
- Auto submit
- Restart
- Manual submission

The frontend countdown is only for display.

The backend always validates the remaining time.

---

# Frontend Responsibilities

The frontend must:

- Display countdown.
- Send heartbeat every 20 seconds.
- Synchronize timer with backend.
- Display warnings.
- Resume assessments.
- Handle reconnects gracefully.

The frontend must **not**:

- Decide assessment expiry.
- Decide submission validity.
- Decide timer completion.
- Modify remaining time.

---

# Backend Responsibilities

The backend must:

- Own timer calculations.
- Own assessment state.
- Detect disconnects.
- Execute timer strategy.
- Auto submit expired assessments.
- Validate every request.
- Reject invalid operations.
- Persist all assessment state.

---

# API Expectations

The implementation may differ, but the system should provide equivalent functionality.

Examples:

```
POST /assessment/start

POST /assessment/heartbeat

POST /assessment/resume

POST /assessment/submit

GET /assessment/session

POST /assessment/restart
```

---

# Security

The server must never trust:

- Browser timers
- Browser clocks
- Client timestamps

All timing calculations must use server timestamps only.

Students must not be able to manipulate remaining time by:

- Changing system clock
- Refreshing the page
- Closing the browser
- Disconnecting the network
- Editing requests

---

# Reports

Reports should include:

- Assessment Status
- Completed
- Auto Submitted
- Paused
- Restarted
- Voided

Timer Strategy Used

Time Spent

Remaining Time

Restart Count

Restart Limit

Auto Submitted

Heartbeat History (optional)

Disconnect Events (optional)

Pause Duration (for pause-timer mode)

---

# README Updates

Update the README with a dedicated section describing:

- Purpose of `TIMER_FUNCTION`
- Default behaviour
- All supported values
- Behaviour comparison table
- Practical examples
- Recommended use cases

Example:

| Strategy | Network Disconnect | Timer | Progress |
|-----------|-------------------|--------|-----------|
| pause-timer | Pauses assessment | Paused | Preserved |
| start-over | Cancels attempt | Reset | Lost |
| none | Continues running | Running | Preserved until auto submission |

Also document:

- Heartbeat architecture
- Why heartbeat is used instead of browser unload events
- Backend timer ownership
- Assessment session lifecycle

---

# Expected Outcome

The final implementation should provide a robust, production-ready assessment session management system where:

- The backend is always the source of truth.
- Assessment sessions are persisted and recoverable.
- Heartbeat monitoring detects unexpected disconnects reliably.
- Timer behaviour is configurable via `TIMER_FUNCTION`.
- All three strategies (`pause-timer`, `start-over`, and `none`) are fully supported.
- Restart limits are configurable per assessment.
- Reports accurately capture assessment lifecycle events.
- The solution is secure, scalable, maintainable, and capable of supporting thousands of concurrent assessment sessions.