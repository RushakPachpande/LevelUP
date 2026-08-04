> **Superseded:** LevelUp no longer uses `TIMER_FUNCTION`, heartbeat, or restart quotas. Incomplete exits discard the attempt; deadline auto-submit remains. See the root `README.md`.

### Configurable Assessment Timer Behaviour (Environment Variable)

Make the assessment interruption behaviour configurable through the `.env` file instead of hardcoding it.

#### Add a new environment variable

```env
TIMER_FUNCTION=start-over
```

If this environment variable is **not set**, the default behaviour must be:

```env
TIMER_FUNCTION=start-over
```

---

### Supported Values

#### 1. `pause-timer`

This mode allows students to resume an interrupted assessment.

**Behaviour**

* If a student unexpectedly exits the assessment (tab close, browser close, network interruption, system crash, etc.), pause the assessment timer.
* Save the assessment state and progress.
* When the student returns, resume:

  * From the same question state.
  * With all previously answered questions remaining locked.
  * With the remaining time exactly as it was when the student disconnected.
* No assessment time should be deducted while the student is disconnected.

**Example**

* Assessment duration: **60 minutes**
* Student attempts for **18 minutes**.
* Student loses internet connection.
* Remaining time at disconnect: **42 minutes**.
* Student reconnects after **2 hours**.
* Assessment resumes with **42 minutes** remaining.

---

#### 2. `start-over` **(Default)**

This mode treats every unexpected exit as a cancelled attempt.

**Behaviour**

* If a student exits the assessment before submitting:

  * Void the current attempt.
  * Discard all answered questions.
  * Discard all recorded progress.
  * Reset the assessment to its initial state.
* When the student starts again, it should behave exactly as if they had never started the assessment.
* Questions should be freshly shuffled (if shuffling is enabled).
* A new timer should begin from the full assessment duration.

##### Attempt Limit

This mode should introduce an **admin-controlled restart limit** during assessment creation/editing.

The admin should be able to configure:

* Maximum restart attempts (e.g. 5)
* Unlimited restart attempts
* Disable restart attempts completely

Every restart caused by an unexpected exit should increment a restart counter.

Store this information in the database and include it in reports.

Reports should display information such as:

* Total restart attempts
* Remaining restart attempts
* Whether the student exhausted the allowed restart count
* Final assessment status

**Example**

Admin configuration:

* Maximum restart attempts: **5**

Student behaviour:

* Starts assessment → closes browser → Restart Count = 1
* Starts again → closes browser → Restart Count = 2
* ...
* After the 5th interrupted attempt, no further attempts should be allowed for that assessment unless the admin modifies the allowed limit.

If the admin selects **Unlimited**, students may restart indefinitely.

If the admin disables restart attempts, the assessment should not be restartable after an interrupted attempt.

---

#### 3. `none`

This mode behaves like a traditional server-controlled timed examination.

**Behaviour**

* The assessment timer continues running on the server even if the student disconnects.
* Closing the browser, losing network connectivity, or shutting down the device does **not** pause the timer.
* When the timer expires:

  * Automatically submit the assessment.
  * Grade only the questions attempted before the timer expired.
  * Mark the submission as **Auto Submitted**.
  * Generate reports normally.

**Example**

* Assessment duration: **60 minutes**
* Student disconnects after **20 minutes**.
* Student returns **50 minutes later**.
* The timer has already expired.
* The assessment has already been auto-submitted.

---

### Implementation Requirements

* The timer behaviour must be determined entirely by the `TIMER_FUNCTION` environment variable.
* Read the configuration during application startup.
* Avoid hardcoding any timer behaviour throughout the application.
* All assessment session logic should respect the configured mode.
* Ensure all reports, analytics, attempt tracking, restart counters, and auto-submission logic remain consistent with the selected mode.

---

### Documentation

Update the **README.md** with a dedicated section explaining the new configuration.

The documentation should include:

* Purpose of `TIMER_FUNCTION`.
* All supported values.
* Default behaviour when the variable is omitted.
* Behaviour comparison for all three modes.
* Practical examples demonstrating each mode.
* Guidance on when an administrator might choose each mode.

The README explanation should be detailed enough that someone setting up the project for the first time can easily understand the differences and select the most appropriate configuration without needing to inspect the source code.
