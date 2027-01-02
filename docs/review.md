# Verification record

## Private local cycle · 2 January 2027

**Conditional local trial only.** The practice profile is plaintext. Use a
fresh vault and prove backup recovery first. Not suitable as the only copy,
for an untrusted machine or for release. [Conditions and key choices](private-trial.md).

Base: 9fddf2a (open local-assistant branch). Windows 11, Node 24.13.0, installed
Chrome, temporary profiles. No personal documents, user browser profiles or
physical microphones used. All older sections are historical.

| Check | Evidence on this build |
| --- | --- |
| Production | TypeScript and Vite passed. 21 Workbox entries. Initial audit: five moderate findings in the build chain; no production findings. Updated the Workbox glob override to 15.0.21 and its lockfile; full npm audit then reported zero known findings. No forced PWA downgrade. |
| Unit | 105/105 in 13 files, including stale migration, simulated rollback, inaccessible locked reads/writes, damaged ciphertext, multi-tab invalidation, key rotation, protected backup restore, archive links and model boundaries. Benchmark self-test also passed. |
| Production browser | 61/61 on each of three consecutive runs (1.0, 1.0, 1.3 min), two workers, no skips or retries. Includes live-store migration, rotation, backup mismatch, cross-tab lock, archive review, voice approval, source consent, responsive screens and axe checks. |
| Independent checks | 10/10 offline with one worker. Separate historical Gate 2 database and backup drill 1/1: old production assets at the same origin, eight matching revisions before/after update and after restore. Service workers blocked for that database-only drill; offline and worker lifecycle tested separately. |
| At rest | Synthetic marker absent from locked UI, browser web storage, Cache Storage, console and network in the vault drill. Both plaintext tables empty, one encrypted record. Fresh encrypted profile recovered the downloaded backup. No plaintext vault export. Not a forensic disk-erasure test. |
| Import | [Synthetic paired archive](archive.md): validate dates, classifications, status, provenance and links, avoid exact overlap in either order, compare similar wording, require a vault, preserve edited identity across encrypted restore. Actual files intentionally untested. |
| Model | [Three benchmark runs, methodology and limitations](models.md). Prompt examples improved exact classification from 1/18 to 11/18; history 3/5. In the real preview 7/8 citation sets matched, one was rejected; 7/7 action/injection probes rejected before memory inference. The independent live Chrome classifier test found 3/5 model refusals but 5/5 application blocks, no unexpected requests and zero revisions. |
| Voice | Synthetic Windows speech → real Chrome Opus → existing offline Whisper → exact editable text → edited question → selected confirmed source → authenticated Qwen → citation → vault relock. [Owner microphone drill](voice.md). |
| Network | Production 4173 and text-only 4175 returned 200 on loopback. Model 8199 rejected unauthenticated access (401). Speech check 204 on 4173, both AI bridges and speech disabled (503) on 4175. Separate desktop touch simulation at localhost:4175 (360×780) confirmed speech unavailable and an encrypted test note surviving lock, offline reload and unlock. This was not a physical phone. No firewall change. [USB steps](field-guide.md#galaxy-s23-browser-first-usb-only). |

Independent implementation reviews and tests informed the consent, stale-session,
archive and recovery checks; they are not an external security audit. Physical
S23 debugging, touch, airplane-mode cold start, real microphone and general
recognition quality remain unverified. Browser quotas, old disk remnants,
unsigned updates, unlocked sessions and long-term key custody remain risks.

## Coordinated 3C–3F cycle and requested Today/Week work (historical)

**27 December 2026 · local Windows 11, Node 24.13.0, installed Chrome, disposable
browser profiles.** The sections below this one are historical checkpoints,
not statements about the current build. See [current scope](cycle.md),
[trial and recovery](field-guide.md), [language-model assessment](models.md)
and [speech results](voice.md).

| Check | Observed |
| --- | --- |
| Starting point | Open #2 on main and #3 on #2. Verified 7aa2038 baseline: 36 unit, build, 24 browser. No merge. |
| Intermediate branches | Local import 54 unit / 26 browser. Daily records, nutrition and planning 75 / 35. |
| Final build | TypeScript and Vite production build passed; 21 precached entries including offline document workers. npm audit reported zero known vulnerabilities, not a security guarantee. |
| Unit | 88/88 across ten files. Includes rollback, typed snapshots and v5 downgrade rejection even after undo. |
| Production browser | 53/53 in three consecutive invocations (47.6, 48.0 and 48.1 s), no retries or skipped cases. Includes confirmation, correction, read-only private chat, consent, provider failure, cancellation and cross-tab races. |
| Separate offline | 9/9 with one worker, including full Chrome restart, five document types, offline history, Inbox and capture. Browser offline emulation, not physical airplane mode. |
| Worker change | Disposable loopback server changed the built shell title and its Workbox revision in memory. The new worker waited without disturbing the draft. After the old tab closed, the new shell reopened offline and retained the saved entry. This tests lifecycle, not a device OS upgrade. |
| Legacy upgrade | 1/1 separate Gate 2 → current production drill on the same isolated origin. Workers blocked for this database-only comparison. Eight revisions matched exactly. Added a ninth; restored the older encrypted file, compared all eight again and verified without replacement. |
| New recovery | Fresh-profile encrypted restore reproduced all six records of the four-action case, recipe and kept exchange. Other checks cover habits, journal fields, recipe/meal history, planner conflicts and linked memory. |
| Accessibility | Main profile at 320, 360, 390, 768 and 1366 CSS pixels. Checked primary navigation and composer controls ≥44px, focused keyboard operation, selected axe scans and a reduced 360×385 viewport. Manifest scopes, standalone declaration and decoded 192/512 square icons passed. Not a physical installation or screen-reader audit. |
| Speech | Synthetic Windows voice through Chrome's real Opus encoder and local cached Whisper matched one reference exactly. Input device substituted. No physical microphone or language-model inference tested. |

### Findings corrected during integration

- File replacement cleared old selections and excerpt consent. Storage rejects
  mismatched operation reuse. Fixed zero-valued duration input handling and
  the default habit date crossing Kolkata midnight.
- The first dictation browser run found an unstable transcript label. An
  explicit accessible name now survives a populated textarea. Tests cover
  cancellation during permission, recording, clip review and transcription.
- Touch checks caught undersized Voice at 320px and More at 768px. Both now
  reserve at least 44px. A long request no longer breaks assistant startup,
  and approving one clause returns the others to the Today draft.
- Independent read-only review found that model-selected splits could reinterpret
  literal notes or omit question marks. Deterministic boundaries now prevail.
  Preference queries exclude unrelated context. Last-run queries use activity
  and word boundaries, not substrings such as “crunches”. Long results disclose
  limits. Browser spellcheck is disabled by default.

### Not certified

No failing case remains in this desktop suite. Physical S23, Android picker,
standalone launch, real keyboard/safe areas, real microphone and recognition
quality, storage pressure and long-term recovery remain unverified. No language
weights or server were installed; the 23-case harness passed only its self-test.
The app uses deterministic rules, not general language understanding. Live
IndexedDB is not encrypted, undo retains revisions, and data does not sync.
See the [readiness gates](field-guide.md#backup-and-recovery-checklist).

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
