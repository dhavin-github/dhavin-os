# Gate 2 contract and verification plan

Only synthetic data belongs in this build. One browser profile and origin own one
local database. The default day boundary is Asia/Kolkata. A day has a civil
date and optional time, independent of the UTC creation instant.

## Boundaries

- Capture accepts a single supported statement or a manual entry. Parsing is
  pure. Unsupported commands have no side effects. No AI, scheduling, payment,
  external action, permanent deletion or network data transport is available.
- A command carries an operation UUID. Its atomic result is one immutable
  revision with a stable entry UUID, increasing revision number, source text,
  source type, creation instant, revision instant, event date and content.
  Undo appends a compensating revision. Edits require the expected revision.
- Notes, reflections and workouts are episodic entries. A preference also has
  a topic. A new preference on a topic preserves previous reports. Derive the
  current value by event date and time, then creation order. Surface conflicts
  for confirmation before saving. A correction revises a report in place.
- History is a projection of latest active revisions. A detail view retains
  the evidence behind corrections. Search and day review read local data.
- A versioned encrypted backup includes every revision and retry ID.
  Validate structure and cross-record invariants before atomic replacement.
  Require explicit confirmation, and refuse replacement after intervening writes.
  A separate readable export is for inspection only.

## Tests defined before implementation

| Case | Expected observation |
| --- | --- |
| Capture and restart | Save a workout, refresh, find it once with its source intact. |
| A05 | Log yesterday across a Kolkata midnight and verify the creation instant and today's list. |
| A06 | Save, change, correct and undo a preference. Verify evidence and earlier values. |
| A08 | Warm the production shell, disconnect, reopen, navigate and capture manually. |
| A09 subset | Export, restore to a clean profile and compare revisions, dates and IDs. Refuse wrong passwords, malformed or partial files. |
| A10 subset | Complete capture, search and correction from a narrow screen and a desktop keyboard. Check focus, contrast and touch targets. |
| A11 subset | Reject scheduling, external actions, payments, negation and ambiguous input without writing. |
| Regression | Retry the same operation, simulate stale edits, invalid dates, concurrent restore and failed writes. Never claim success on failure. |

A01–04 and A07, plus full A09–11, need later modules. A physical S23 cold launch,
upgrade and recovery drill are separate release checks. No model benchmark is
implied by passing parser tests.

## Starting memory checks

- A fresh profile starts empty. Existing sample history stays in its original
  database and is reachable through the demo. Prevent cross-profile restores.
- Keep drafts in memory until review. Blank answers and deselected items create
  no records. Treat pasted text as inert. Never infer tasks, goals or activity.
- Confirm the selected fields in one transaction. Reject a stale review if
  another tab saves first. Retrying the same operation must not duplicate data.
- Verify the greeting, context retrieval, correction, history search, review
  cancellation, narrow-screen layout, offline reload and encrypted round trip.
