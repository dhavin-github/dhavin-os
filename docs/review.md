# Verification record

**Ready for synthetic evaluation. Hold real personal use and release.**

## Gate 3B — Personal memory and onboarding

**2026-12-26 · Windows 11 x64 · synthetic inputs only.** Based on Gate 3A
at f94605d. Node 24.13.0, Playwright 1.66.1 and installed Chrome
159.0.8154.113. The browser checks used the production build on an isolated
loopback origin, not the development server or the owner's profile.

| Check | Observed |
| --- | --- |
| TypeScript and production build | Passed. The service worker precached 14 entries. No new runtime dependencies. |
| Vitest | 36/36 passed. Includes all 14 categories, input and event dates, verification, explicit goal approval, exact retries, stale edits, batch rollback, evidence validation, versioned exports and recovery. |
| Independent full Playwright runs | 24/24 three times (30.1, 28.9 and 46.7 s). No skips, retries, arbitrary sleeps or timeout increases. |
| Separate offline run | 4/4 with one worker. Cold page and capture, complete browser restart, starting context, and offline memory filtering and source inspection after reload. Chrome offline emulation, not physical airplane mode. |
| Legacy upgrade drill | Production Gate 2 to 3B on one disposable origin with service workers blocked for this drill only. All eight exported revisions matched after upgrade. Added a ninth, restored the older encrypted backup and compared all eight again after reload. The matching file then verified without replacement. |
| Typed evidence recovery | Linked an observation to a reflection, corrected the reflection, then restored an encrypted backup to a clean browser profile. The journal showed the correction; the observation displayed the original text and a changed-source warning. |
| Narrow screen and keyboard | At 320 CSS pixels, edited a pasted proposal, excluded another, saved two items, reopened offline and filtered by category, verification and search. The memory list had no horizontal overflow or axe violations under the tested WCAG 2.0/2.1 A/AA tags. Escape returned focus to the selected memory. |

Review found two independent draft-loss risks. Saving a new preference from
Today could clear unrelated composer text. A matching save in another tab could
hide an open onboarding field. The composer now clears only for its own saves,
and open prompts stay stable while the conflict check uses current records.
Both scenarios have browser regressions. A separate undo check left the earlier
journal entry active and retained all five revisions. A unit test changed the
second item before undo and verified no partial change to the batch.

**Scope:** A06 covers reports, corrections, sources and undo. A05 and A08–11
have evidence for the implemented features only. Review the
[synthetic walkthrough](../README.md#starting-memory) and
[memory contract](foundation.md#gate-3b-memory). Confirmation is a user
assertion; linked evidence does not prove a pattern. Conflicts use matching
category and topic, not semantic inference. No conversation store exists yet,
so private conversation exclusion remains pending. Physical S23, screen reader,
large-history and live service-worker upgrade checks remain open. Browser data
is not encrypted at rest by the app. No later modules or release are approved
by these results.

## Gate 3A — Windows verification

**2026-12-26 · synthetic inputs only.** Windows 11 x64, Node 24.13.0,
Playwright 1.66.1 and installed Chrome 159.0.8154.113. Baseline: GitHub
main at b31a24c. Tests used a production preview on 127.0.0.1:4181, not
the development server. No retries, skips, sleeps or timeout increases.

### Diagnosing the two failures

1. The keyboard test failed in two of three traced baseline runs. The trace
   target for the corrected text was the editor textarea. Reload began while
   the dialog was still open. The original reflection reappeared; the new
   search correctly found no match. This was not a search-index failure.
2. The restart trace likewise marked the read-only capture textarea as the
   target, before the note appeared in the log. The shell and samples loaded
   offline but the unconfirmed write could be interrupted by closing Chrome.
   With short paths and the old assertion, all six untraced runs lost the note;
   five traced runs passed. Tracing changed the timing.
3. A distinct issue surfaced with long per-test profile paths: three traced
   runs stalled awaiting service-worker readiness before any capture. Using
   short disposable directories under the output root eliminated this symptom.
   This isolates a path-sensitive Windows issue, not a proven Chrome internals diagnosis.

On the unchanged Gate 2 build, waiting for transaction confirmation and the
actual list entry gave 6/6 passes per affected test without tracing. The full
baseline suite then passed 12/12 three times. The restart check also verifies a
new offline write after reload. No loss of a confirmed write was reproduced.

### Integrated results

| Check | Observed |
| --- | --- |
| TypeScript, Vite and production service worker | Passed; 14 precache entries reported by the PWA build. |
| Vitest | 27/27. Includes populated Dexie v1 to v2, stable operation IDs on retry, rollback, invalid histories, tampered ciphertext and hidden sample provenance. |
| Independent Playwright invocations | 17/17 three times (19.1, 19.2 and 27.6 s). Includes aborted writes, personal and demo recovery, cross-profile rejection both ways, stale review in another tab, 320px recovery and keyboard/axe checks. |
| Separate production offline run | 3/3: cold page with loopback-only requests, complete Chrome restart, and starting memory retrieval/correction. Browser offline emulation, not a physical airplane-mode test. |
| One-off real-build upgrade drill | Passed twice. Served the old production assets and then the new build on the same isolated origin with service workers blocked for this drill only. Eight synthetic revisions across all five kinds including correction and undo matched the pre-upgrade JSON rows exactly. Added a ninth revision, restored the Gate 2 encrypted file, reloaded, compared all eight rows again and verified the same file without replacement. |

To repeat the automated checks, use the [README](../README.md#verification)
and run the Playwright command three times against the same built assets.
For focused checks use `npx playwright test --grep offline --workers=1`.
Keep profiles, traces, screenshots and downloads outside Git. For a two-build
drill, preserve a Gate 2 production build separately, use a disposable browser
profile on one fixed origin, and compare the exported rows, not export times.

### Mobile installation assessment

The production manifest declares standalone display, a root start URL and
192/512px icons. A phone's localhost is not the laptop. For an authorized S23
drill, prefer [USB port forwarding](https://developer.chrome.com/docs/devtools/remote-debugging/local-server)
from phone localhost:4173 to laptop 127.0.0.1:4173. Use that exact phone origin
throughout. Plain LAN HTTP is not a substitute for
[HTTPS or loopback](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
Test browser-only first: [Android installation](https://web.dev/learn/pwa/installation)
can involve cloud WebAPK packaging or fall back to a shortcut. No install,
external integration or deployment was performed. Physical touch, cold boot,
offline upgrade and recovery on the phone remain unverified.

### Scope and remaining risks

A05–06, A08–11 have coverage for the current foundation only. A01–04, A07 and
later-module coverage are pending. No sensitive-use or release sign-off.
Same-origin storage is unencrypted and subject to clearing. History is still
loaded in memory; the encrypted file limit is 32 MiB. Full-scale performance,
power loss, live service-worker upgrades, screen readers and inference benchmarks
remain unverified.

## Gate 2 evidence (historical)

Tests ran on Linux with Node 24 and system Chromium 156 using synthetic inputs.
The TypeScript and Vite production build passed. Vitest passed 22 checks.
Playwright passed 12 browser tests. npm audit reported no known vulnerabilities in the installed tree.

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

### Architecture and constraints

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

### Starting memory follow-up

The main profile uses an empty database. The demo keeps the original sample database.
Additional tests exercised selective review, cancellation, offline retrieval and
correction, duplicate paragraphs, stalled reviews, atomic rollback and backup contents.
On the running preview, a separate browser check confirmed that a profile backup
restored successfully and cross-profile restores were refused in both directions.
The owner’s authenticated preview session and physical devices were not tested.

### Outstanding at Gate 2

- Define data retention, permanent deletion and local device protection before sensitive use.
- Verify trusted installation, airplane-mode cold boot, touch, dictation, real
  upgrades and recovery on an S23. Desktop Chromium is the only tested browser.
- Maintain restore capacity as history grows. Browser storage, manual backups
  and an encrypted recovery file limit of 32 MiB each carry risk.
- A01–04 and A07 are pending. Planning, inbox, meal calculations, complete
  fitness tracking, multi-intent interpretation, behavioural reports and private
  conversation mode are outside the foundation.
- No AI configuration or model is present. Laptop inference, memory usage and
  latency are unverified. No sync, new subscription or deployment was introduced.
