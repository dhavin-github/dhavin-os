# Local cycle • live checklist

Baseline: 7aa2038 (open #3 on #2). Windows: 36 unit tests, production build and 24 browser tests passed. No reported failing baseline checks. Synthetic data only.

| Status | Interface and acceptance check |
| --- | --- |
| Passed: 54 unit, 26 browser including offline import | File → bounded local text → user-selected Setup writes. Test each format, hostile instructions, no network, resume, duplicate recognition after editing, undo and encrypted restore. |
| Active | Recovery: typed payload, immutable evidence and version checks. Keep existing profiles apart. Pending: test the upgraded build on one isolated origin. |
| Active | Local speech accepts only explicit clips; no retention. Check cancel, denial, offline and transcript review. Model returns constrained intent labels, not writes. Compare cold start, first token, latency, working set and correctness against synthetic cases. |
| Passed, synthetic | A01/02: Proposed task → reviewed individual block. Monday start. A lab must not move an unrelated session or protected time. |
| Passed, synthetic | A03: snapshot a modified shake; compare ingredients, totals and unknown values across edits and recovery. |
| Pending | A04: four independent cards from shake/push/tired/Fanout. No automatic recipe or schedule writes. Private text never enters durable state. Reject unsafe requests. |
| Passed, synthetic | A05/07: Kolkata dates, multiple entries, mood/energy/context, optional activity report. Separate missing, travel and explicit rest. Warn before duplicate activity; pin at most three habits. |
| Unverified | A06 and A08–11 integrated: run all regressions, narrow layout, keyboard, service worker, offline and restore checks; independent review. |
| Blocked on permission or hardware | New language-model download, physical S23, debugging and install. No deployment, synchronization or merge. |

Shared interface: validated Draft → user-authorized Write → one immutable Row in Dexie. Edits require the expected revision; undo appends. Export snapshots include all revisions. Modules receive active rows, local civil day and a save callback; imported or generated content has no tools or executable actions.
