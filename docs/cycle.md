# Local cycle • live checklist

## Private local cycle · 2 January 2027

See [current verification](review.md), [private setup and recovery](private-trial.md),
[measured inference](models.md), [archive format](archive.md), [voice](voice.md)
and the [S23 USB drill](field-guide.md#galaxy-s23-browser-first-usb-only).
Local CPU inference, checked memory citations, encrypted live storage, v6 recovery
and synthetic transcription are implemented. The microphone, physical S23 and
actual personal documents were not used. No merge, sync or release.

## Previous cycle · 27 December 2026 (historical)

Baseline: 7aa2038 (open #3 on #2). Windows: 36 unit tests, production build and 24 browser tests passed. No reported failing baseline checks. Synthetic data only.

| Status | Interface and acceptance check |
| --- | --- |
| Passed: 54 unit, 26 browser including offline import | File → bounded local text → user-selected Setup writes. Test each format, hostile instructions, no network, resume, duplicate recognition after editing, undo and encrypted restore. |
| Passed: synthetic recovery and historical drill | Versions 1–5, immutable evidence, profile isolation, stale writes and exact restore. Gate 2 upgrade and restore compared all eight revisions on one isolated origin. |
| Passed: synthetic speech; blocked: LLM measurements | Chrome Opus → loopback → offline Whisper → exact editable transcript. Denial and cancel tested with substitutes. Provider accepts constrained labels, not writes. No LLM weights approved. |
| Passed, synthetic | A01/02: Proposed task → reviewed individual block. Monday start. A lab must not move an unrelated session or protected time. |
| Passed, synthetic | A03: snapshot a modified shake; compare ingredients, totals and unknown values across edits and recovery. |
| Passed, synthetic | A04: four independent cards from shake/push/tired/Fanout. No automatic recipe or schedule writes. Private text never enters durable state. Reject unsafe requests. |
| Passed, synthetic | A05/07: Kolkata dates, multiple entries, mood/energy/context, optional activity report. Separate missing, travel and explicit rest. Warn before duplicate activity; pin at most three habits. |
| Passed in tested scope | A06 and A08–11: preferences and sources, offline restart, updated worker, recovery, keyboard, touch geometry and forbidden actions. 88 unit, 53 browser × 3, 9 offline, 1 historical drill. [Details](review.md). |
| Pending / unverified | Physical keyboard, touch, screen reader, microphone and cold start on Android. LLM speed, quality and memory. Live-storage encryption and release hardening remain future work. |
| Blocked on separate approval or hardware | Model/runtime download and actual S23 USB testing/installation. No deployment, synchronization or merge. |
| Ready for review | Implementation and desktop checks complete for this cycle. Synthetic trials only. [Walkthrough and readiness](field-guide.md). |

Shared interface: validated Draft → user-authorized Write → one immutable Row in Dexie. Edits require the expected revision; undo appends. Export snapshots include all revisions. Modules receive active rows, local civil day and a save callback; imported or generated content has no tools or executable actions.
