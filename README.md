# Dhavin OS

A local-first personal journal and capture tool. Gate 3A adds reliability and
recovery checks to the Gate 2 foundation.
**Use synthetic data for evaluation.** The main profile starts empty.
The separate demo opens the original sample database.
There is no synchronisation, AI model, hosted service or external account.

## Run locally

Use Node.js 24 LTS (24.4+ for disposable browser test profiles) and npm.
From the project root, run these commands in PowerShell or a terminal.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) in Chrome or Edge.
Use the same scheme, hostname, port and browser profile each time. A different
origin, including localhost in place of 127.0.0.1, will show a different database.
Use an isolated browser profile and reserve the port for this demo. Allow the
first load to complete online with the local server running before testing offline.
Press Ctrl+C to stop the server. Close all app tabs before checking a rebuilt version.

For development use `npm run dev`. Service workers are enabled in the production
build only. Opening index.html directly cannot provide a reliable offline app.

## Starting memory

Open Today and choose **Set up memory**. All prompts are optional. Paste notes
in Background notes, separating entries with a blank line. Select Review entries,
uncheck anything to exclude, and save. Closing the form discards its draft.
The preferred name changes the greeting. Current focus, routine and background
notes are searchable context. Communication style is a preference. Only the
explicit first note is saved as a note for today. Nothing schedules work or
changes goals. AI is off.

Inspect or correct records through Memory. Choose Add context to supply more
background. You can review up to 80 items per batch and 8,000 characters per
memory. Data belongs to this browser and origin. Download an encrypted backup
before moving browsers or leaving a temporary preview. A fresh preview URL may
have a different database. Avoid sensitive data. The demo and main databases
share one origin and are not a security boundary.

## Two-minute walkthrough

Choose **Explore demo** for the sample walkthrough. Existing foundation records
are still accessible here. Return to my profile switches back to your own entries.
Backups containing demo samples can only be restored from demo mode.

1. **0:00–0:20** Open Today. Type `Did push yesterday` and press Enter. The
   confirmation shows the event date. Today's entries stay unchanged.
2. **0:20–0:40** Open History, search for push, select yesterday's result
   and expand Source and revisions. Edit the workout, then undo the change.
3. **0:40–1:00** Return to Today. Enter `I prefer evening workouts`.
   Review the sample morning preference, save both and inspect Memory.
4. **1:00–1:20** Enter `Schedule gym tomorrow`. Observe the unsupported command
   message. No plan is created. Clear the draft. Use Reflection to record a
   synthetic observation for yesterday. Reload and search for it.
5. **1:20–1:40** After the offline shell is ready, use browser offline mode,
   refresh and enter `Note: Look for the library book`. Search for it.
6. **1:40–2:00** Open settings, download an encrypted backup and inspect
   Restore. Use the separate recovery drill below before relying on a backup.

The question-mark button lists examples. Shift+Enter inserts a newline.
The parser accepts one statement at a time, including `Note: …`,
`Reflection yesterday: …`, completed push, pull, legs and running commands,
and morning, afternoon or evening workout preferences. Choose a quick button
to record free text. Any instructions in a note are stored as inert content.
Keyboard dictation depends on the keyboard provider and may leave the device.

## Backup and recovery drill

Data & privacy reports browser persistence and, where supported, estimated
usage for the whole origin. The last encrypted download **request** is local
to the selected profile. It cannot prove a file was saved or kept. A new
revision, including undo, makes that request out of date. Exporting readable
JSON does not count. For a non-destructive check, open Restore and review the
file in the original profile. If all revisions match, no replacement is offered.

1. In Data & privacy, choose Back up. Use a unique passphrase of at least 12
   characters. Store it separately. Copy the downloaded .dhavin file off-device.
2. Open the same build in a new normal browser profile. Select the same mode
   (personal or demo). Choose Restore, select the backup, enter its passphrase
   and review the timestamp and counts.
3. Confirm replacement only after checking the target. If history exists, check
   the acknowledgement before choosing Replace local data. This replaces all local
   revisions, including edits. The operation is atomic. It does not merge data.
4. Reload and compare active entries, dates, sources and revisions. A wrong
   passphrase, corrupt file or intervening write should prevent replacement.

Backups use Web Crypto AES-256-GCM with a fresh 96-bit IV and PBKDF2-SHA256
with a fresh 128-bit salt and 600,000 iterations. The passphrase is unrecoverable.
The encrypted file limit is 32 MiB. The independent JSON export contains readable
private text including undone records. It cannot be imported. Keep exports out of Git.

Browser records have no app-level encryption. Storage may be evicted or cleared.
Request persistence in settings where available. Only external backups protect
against loss of the whole profile. Undo preserves history and is not erasure.

### Upgrading from Gate 2

Back up each profile and close old tabs first. Use the same browser profile and
origin. The first open of each database adds a local metadata table without
rewriting history. Gate 2 encrypted files remain readable. Download history
starts empty and is never imported. Do not downgrade the database in place:
if an older build is needed, use a separate browser profile and the pre-upgrade
backup. See the [Windows verification and mobile assessment](docs/review.md#gate-3a--windows-verification).

## Verification

```sh
npm test
npx playwright install chromium
npm run e2e
npm audit
```

To use a trusted installed Chromium, set CHROMIUM_PATH to its executable instead
of installing Playwright Chromium. Tests run on an isolated loopback port, 4181.
The build pins a patched glob dependency under workbox-build. Revisit the override
when upgrading the PWA plugin and rerun offline restart tests.

See [contracts and cases](docs/foundation.md) and [review evidence](docs/review.md).
