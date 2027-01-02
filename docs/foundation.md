# Foundation contracts and verification plan

Use only synthetic data for development. See [private trial conditions](private-trial.md). One browser profile and origin own one
local database. The default day boundary is Asia/Kolkata. A day has a civil
date and optional time, independent of the UTC creation instant.

The foundation and Gate 3A/3B sections below describe the original contracts.
See the [cycle checklist](cycle.md) and [current verification](review.md)
for later additions. Approved planner writes, opt-in kept exchanges and
explicit local preview requests now exist. No deployment or sync is included.

## Original boundaries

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

## Gate 3A recovery contract

- Save success follows transaction completion, not a change to a draft field.
  Request strict IndexedDB durability. A failed write keeps the draft. Wait for
  confirmation before leaving; a process killed during a write can abort it.
- Keep the two database names. Only the original demo may seed or write a
  Sample revision. Check the complete history (not just active heads) before
  previewing and committing a restore. The legacy format identifies demo
  histories by Sample provenance. This is accident prevention, not a security
  boundary against someone able to rewrite the origin or re-author a file.
- Dexie v2 retains the v1 revisions table and adds only recovery metadata.
  An encrypted download request records its time and revision count after
  comparing the exported snapshot with local history. Revisions only append;
  replacement clears the receipt in the same transaction. Never include this
  device-local state in an export or infer file existence from it.
- Both sides use the dhavin/1 history validator. Compare shared operation IDs
  against their immutable content. Identical files require no write. Otherwise
  review counts, require explicit confirmation, and recheck local revision IDs
  inside the transaction before clearing anything. Storage failure rolls back.

## Gate 3B memory contract

- Keep the existing journal, database names and Dexie v2 indexes. Memory is
  optional metadata on a Context or Preference revision. Valid categories are
  Background, Fact, Episode, Observation, Person, Priority, Project, Learning,
  Career, Academics, Routine, Goal, Experience and Preference. Learning includes
  courses. Only Preference uses the Preference kind. Earlier topics get a
  read-time category and Unverified status; never backfill stored revisions.
- Generate proposals locally from optional prompts and blank-line-separated
  paragraphs. Do not execute or infer actions from pasted text. Save only selected
  items and retain the original trimmed input of each accepted item separately
  from its edited wording. Review at most 80 items, each up to 8,000 characters.
  The explicit first note is a journal entry, not a memory.
- Check the reviewed snapshot inside one transaction. Reject stale selections,
  conflicting operation IDs, duplicates and multiple reports on one keyed topic
  in a batch. An exact retry creates no new revisions. Batch undo compensates
  each original Setup revision in one transaction or none if any head changed.
- Group reports by category and case-insensitive, trimmed topic. Unnamed
  Background notes are independent paragraphs. Require confirmation against
  the current revision before retaining another report. Sort by event day,
  optional time (timed first), creation instant and stable ID, newest first.
  Determine current/previous **before** filtering. A correction preserves the
  record ID, topic, category and creation instant and appends a revision.
- Verification is a user assertion, not an inference. New memories start
  Unverified. Editing substance, event details or links resets the editor to
  Unverified. Require explicit goal approval on creation and correction;
  invalidate consent when the draft changes. No planning side effect.
- An Observation must reference 1–12 distinct active Note, Reflection or Workout
  revision IDs at save time. Other categories cannot attach evidence. Later
  corrections or undo do not retarget or erase the original evidence. Show
  that the source changed; require current links when revising an observation.
- Export histories with typed metadata as dhavin/2. Keep dhavin/1 for histories
  without it. Verify the envelope and payload versions agree and reject broken
  references, invalid category changes and version 1 files with typed metadata.
  Recovery checks historical links against retained revisions, not just heads.
- At Gate 3B there was no conversation store or model. Private conversations must
  bypass persistent memory, including proposals, history and exports.
