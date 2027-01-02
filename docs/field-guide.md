# Private evaluation guide

**Start with a disposable, synthetic trial.** See [private trial conditions](private-trial.md)
before considering limited personal use. Plaintext practice, sole-copy storage
and release are not approved for sensitive records.
There is no cloud account, sync, subscription or paid inference. Hardware, electricity,
storage and optional downloads are not included in that claim. The preview is a test
server, not an authenticated service or a permanent installation.

## First five minutes

Use a new, normal browser profile without accounts, sync or extensions. Do not use a
profile containing personal data. Visit [the built preview](http://127.0.0.1:4173/).
Do not change hostname, port, protocol or profile during a trial. Explore demo uses a
separate sample database, not the new tools. The empty main profile is the place for
**synthetic** trials of these features.

1. **Today → Set up memory** (or **Memory → Add context**). Skip any questions.
   Try a fictitious introduction, paste two paragraphs separated by a blank line
   or choose local TXT, MD, JSON, text PDF and DOCX files. Use **Choose documents**
   on a phone or drop files in the picker on desktop. Use files on the device, not
   an online file-provider location. Inspect the preview. Pause retains the draft
   in this tab only until reload. Closing without pausing discards it.
2. **Review entries**. File passages start unchecked. Choose one, edit wording,
   category, topic, day and verification. Repeated passages are detected; inspect
   conflicts before retaining both reports. Approve a goal separately. Save the
   selection together, then check **Memory → Source and revisions**. Undo is
   another revision, not erasure. A changed batch cannot be undone as a unit.
   See [limits and dependency assessment](extraction.md).
3. **More → Nutrition → Try sample shake → Save recipe**. Back on Today choose
   **Assistant → Try example → Review request**. Review the four cards independently.
   One synthetic serving with an extra banana is 140 kcal, not a change to the
   120 kcal base recipe. The workout and tired reflection are separate logs.
   **Keep in Inbox** does not book time. Saturday remains part of the wording.
   With no unambiguous recipe, expect a question instead of a guessed meal.
4. Ask `What did I log today?`, `When did I last do push?` or
   `How many calories today?`. Try **Review or correct latest log**. An edit
   creates a new revision. Check History and ask again. Responses are snapshots,
   not automatically recomputed after a correction. No general chat model runs.
   **Keep exchange** saves the whole question (even rejected clauses) and the
   summary as it stands, not a live link. Regular chat is otherwise temporary;
   approved actions are durable. **Private chat** is read-only, excludes the
   model, and discards the dialog on close. It is not a separate security domain.
5. In **Week** propose Monday and Wednesday sessions. Edit and approve one,
   reject the other. Try a fixed 13:00–14:00 lab, flexible 14:00–14:45 workout,
   protected 15:00–16:00 rest and 17:00 reading on a future day. Extend the lab to
   15:00. Review the suggested 16:00 move, then approve the lab separately.
   These are two writes: abandoning the second does not roll back the first.
   Check Today or Week. All planned times and journal days use Asia/Kolkata.

## What can leave or survive a session?

- Practice and demo store plaintext in IndexedDB. **Enable vault** protects
  the main history and backup receipt at rest; explicit lock covers other tabs.
  Same-origin code, a compromised browser or an untrusted service taking
  over the port can still compromise an unlocked session. Demo isolation prevents accidents, not a same-origin attacker. Device
  encryption and a lock screen help; neither protects an unlocked browser.
- File names, original files and unchecked passages are not saved by the app.
  A selected passage stores its reviewed wording, format, position and matchable
  fingerprint. Approving verbatim wording can retain the entire text of a short
  document. A separate original excerpt is opt-in. Guided and pasted answers
  preserve original selected input. Earlier versions and undone content remain
  in history and backups. Only practice/demo offer plaintext exports. No secure deletion is promised.
- Production assets, including fonts and parsers, are served from this origin.
  The service worker precaches the application, not an encrypted user database.
  The preview restricts network destinations, framing, camera and location.
  There is no analytics or remote AI path. Explicit voice transcription sends a
  short clip to the laptop; an explicitly enabled local classifier receives a
  chosen message only. **Ask Qwen** separately sends a question, selected
  confirmed memory fields and optionally the previous question and citations.
  These requests are not cached. No app audio files are
  written. The OS, keyboard, third-party extensions, enhanced spelling services,
  crash dumps, clipboard, developer tools and downloads are outside this guarantee.
  Use typing with a trusted offline keyboard. Do not use personal material in
  development, traces, bug reports, screenshots, tests or the repository.
- Close all app windows before using a rebuilt version. A waiting worker must
  not take over a live draft. Finish or discard drafts first, reopen online
  on the identical origin and verify the new version before going offline.
  Avoid mixing builds or running other software on the same origin. Development
  mode exposes project code and has no production service worker. Never rely
  on the development server as a personal vault.

## Backup and recovery checklist

Run this in a synthetic profile before considering any real use.

- [ ] Open **Data and privacy settings → Storage and privacy**. Check storage
  usage and request persistence if available. Browser cleanup, eviction, a lost
  device or clearing site data can still destroy records.
- [ ] Create a correction and an undo. **Back up** with a unique passphrase of at
  least 12 characters. Secure the passphrase separately; there is no reset.
  Check that the encrypted download actually exists. A receipt only means
  the app requested a download. Keep a second independent, offline copy.
- [ ] In **Restore** choose that file and review it with its passphrase. A
  matching history should verify without replacement. Cancel on any unexpected
  count, date, mode or error. A readable JSON export is not a recovery file.
- [ ] In a **second empty browser profile**, open the same build and mode,
  enable and unlock a new vault for v6, select the backup, review counts, confirm the empty target and choose
  **Replace local data**. Reload. Compare dates, IDs, wording, totals and
  revisions, including undone data. Replacement is atomic, not a merge. On a
  nonempty target first preserve and verify the existing data independently.
- [ ] Back up again after changes and before upgrades. Keep the previous build
  and its pre-upgrade backup. Test rollback in a separate profile, never by
  downgrading a live database. The encrypted envelope has a 32 MiB limit;
  monitor size before history outgrows recovery. New record types need newer
  readers. See [format and rollback notes](../README.md#upgrading-from-gate-2-or-gate-3a).
- [ ] For higher-risk use: review trusted installation,
  signed updates, key custody and erasure policy; verify cold start, update
  and actual recovery on the target device. Reassess import dependencies, backup
  capacity, accessibility and privacy. A passing test suite does not close them.

## Galaxy S23: browser first, USB only

**Physical test pending.** A separate, text-only loopback preview is prepared.
A 360×780 desktop Chrome simulation at the forwarded hostname passed the
disabled-speech, vault lock, offline reopen and unlock checks. That is not
a physical phone result. No unattended debugging or installation. No firewall changes, LAN binding, public
URL, tunnels or root certificates are needed. USB debugging grants significant device access. Turn it on only during your test.

1. **Laptop:** use the separate [text-only preview](http://127.0.0.1:4175/)
   on **4175**, with both speech and language bridges disabled. Do **not**
   forward the private preview (4173), development server (5173) or model (8199).
   To restart this extra preview from a clean terminal without DHAVIN variables,
   run `npm.cmd run preview -- --host 127.0.0.1 --port 4175 --strictPort --bypass-lock`.
   On Windows open desktop Chrome at `chrome://inspect/#devices` and select
   **Discover USB devices**. Do not install tools or drivers silently if the
   device is absent.
2. **Phone, when ready:** unlock it. In **Settings → About phone →
   Software information** tap **Build number** seven times and confirm the PIN
   if asked. In **Settings → Developer options**, turn on **USB debugging**.
   Connect a data-capable cable. Verify the laptop and approve its authorization
   prompt only for this session. Do not select permanent trust. If device
   security policy blocks debugging, stop rather than disabling protections.
3. **Laptop:** in the Devices page select **Port forwarding**. Map phone port
   `4175` to laptop `127.0.0.1:4175`. Remove unnecessary mappings, enable
   forwarding, then **Done**. Check the active indicator. See
   [Chrome's USB instructions](https://developer.chrome.com/docs/devtools/remote-debugging/local-server),
   [remote device setup](https://developer.chrome.com/docs/devtools/remote-debugging)
   and [Android developer options](https://developer.android.com/studio/debug/dev-options).
4. **Phone:** in regular Chrome open **http://localhost:4175/**. Use this
   exact origin each time. Enable a test vault before adding a synthetic note. Check that the keyboard
   does not hide the input or submit control, navigate using one thumb, rotate,
   and select a small offline test file from local storage. Check that Voice reports unavailable without asking for permission.
   Verify lock and unlock; do not select real files.
   There is no phone Whisper runtime; use the laptop for the microphone drill.
5. Reload once while connected. Disconnect the cable and reopen from the same
   address in airplane mode. Check cold launch, capture, search and editing.
   Reconnect for an update and repeat the clean-profile recovery drill. Do
   not clear an existing profile. Record any OS restrictions or missing features.
   Phone and laptop records are **independent** even while forwarding.
6. **Installation is a separate decision.** Chrome menu → **Add to Home screen**
   may offer a shortcut or installation. Stop before accepting if cloud packaging
   is not acceptable: [Android WebAPK signing](https://web.dev/learn/pwa/installation)
   can involve a provider service, and a localhost install may not be offered.
   A shortcut is not evidence of standalone installation. If authorized and
   available, open the installed icon, check standalone display, cutouts,
   keyboard, offline restart, backup and update. None of those physical results
   can be inferred from desktop Chrome.
7. Disable forwarding, unplug, switch off USB debugging and revoke debugging
   authorizations on the phone. Do not leave an open debugging relationship.

For long-term private use prefer a separately reviewed, signed Android build
with packaged offline assets, no public server, platform-backed key storage,
encrypted live records, recovery independent of the phone, and authenticated
versioned updates. Test restore and rollback before changing storage. This
package, key lifecycle and update channel do not exist yet.

## Future synchronization contract — design only

No background jobs or network transport. If explicitly authorized later, pair
devices and use an established authenticated end-to-end encryption library
with revocation and independent recovery keys. Transfer versioned batches
containing a profile ID, device ID, stable entry UUID, immutable operation UUID,
parent operation ID(s), revision number, event day/time and payload or withdrawal.
Reject unknown profiles, broken chains and reused IDs with different content.
Ignore identical retries. Never use wall-clock order to overwrite divergent
parents. Stage and show both versions; resolve each conflict explicitly as a new
revision. Recheck evidence, consent, habit limits and schedule conflicts before
atomic application. Preserve undo history, take a verified snapshot first, and
test interruption, replay, recovery and device loss. Exclude transient chats,
audio, raw files, device receipts and unapproved proposals.

## Food reference data

All sample values are fictional. **Unknown is not zero.** Labels, measured
household portions and raw/cooked state determine the arithmetic. A recorded
serving contains independent ingredient, source, quantity and nutrient snapshots.
No language model computes these values.

- [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/#licensing)
  identifies its data as public domain/CC0. If used later, pin a release, keep
  FDC IDs and provenance, and review the preparation and portion basis.
  It is not a substitute for validated regional recipes.
- The [Indian Nutrient Databank paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC11277795/)
  and [published repository](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-)
  are relevant to Indian foods and dishes. A paper's license is not enough to
  conclude that every source table can be redistributed. Review rights for each
  component, including [IFCT 2017](https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf),
  before bundling. No reference dataset or external API is connected here.
