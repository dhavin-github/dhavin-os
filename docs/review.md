# Gate 2 review

**Ready for synthetic evaluation. Hold real personal use and release.**

## Evidence

Tests ran on Linux with Node 24 and system Chromium 156 using synthetic inputs.
The TypeScript and Vite production build passed. Vitest passed 20 checks.
Playwright passed 10 browser tests. npm audit reported no known vulnerabilities in the installed tree.

| Area | Observed result and scope |
| --- | --- |
| Capture and retrieval | Supported commands and manual entries survived reload. Search found corrected text. Undo and retry checks passed. |
| A05 subset | Yesterday's workout used Kolkata time at 00:05 despite a different browser timezone. Nutrition is pending. |
| A06 | Current and historical workout preferences were inspectable. Same-topic additions needed review. Topic changes through correction were refused. |
| A08 foundation | Production assets and data reopened offline after closing and relaunching the Chromium process. Manual logging continued. The tested flow contacted loopback only. |
| A09 subset | An encrypted download restored into another browser profile. Bad passwords, truncation, inconsistent revisions, stale restore previews and simulated storage failure were rejected. Habits and recipes remain pending. |
| A10 subset | Tested 320, 390, 768 and 1366 CSS pixels. Keyboard editing and focus return passed. Automated axe checks covered the three main views at 390px. Inbox, screen readers and physical touch are pending. |
| A11 subset | Scheduling, payments and email commands performed no actions. There are no external executors, model or schedule editor in this build. |

The independent verifier reproduced a preference topic bypass, acceptance of
zero-minute workouts and two dialog focus and naming problems. Regression tests
cover the fixes. A separate reviewer supported a synthetic demonstration only.
The final suite adds one more backup tampering check after that review.

## Architecture and constraints

React renders a single local application. The command interpreter returns one
validated draft or declines. Dexie transactions append immutable revisions under
schema v1. Each revision carries its own operation UUID. The repository checks
stale writes against the current revision. The history view searches active entries
and their latest input. The detail view exposes prior revisions. Civil event days
and optional local times are interpreted in Asia/Kolkata.

Restore stages validated data in memory and compares revision IDs in the same
transaction as the replacement. The app reads the entire revision set into memory.
Benchmark and paginate before large-scale use. Rehearse a schema migration
before changing the persisted format. No migration between released versions has
yet been tested.

## Outstanding

- Use a separate empty dataset for personal use. Synthetic records are currently
  auto-seeded. Define data retention, permanent deletion and local device protection.
- Verify trusted installation, airplane-mode cold boot, touch, dictation, real
  upgrades and recovery on an S23. Desktop Chromium is the only tested browser.
- Maintain restore capacity as history grows. Browser storage, manual backups
  and an encrypted recovery file limit of 32 MiB each carry risk.
- A01–04 and A07 are pending. Planning, inbox, meal calculations, complete
  fitness tracking, multi-intent interpretation, behavioural reports and private
  conversation mode are outside the foundation.
- No AI configuration or model is present. Laptop inference, memory usage and
  latency are unverified. No sync, new subscription or deployment was introduced.
