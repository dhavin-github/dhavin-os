# Dhavin OS

A local-first journal, memory library and weekly planner with optional document
import, encrypted live storage, daily records, opt-in local AI and laptop dictation. See the
[private evaluation guide](docs/field-guide.md) for the full demo, recovery
checklist and Samsung Galaxy S23 USB test.
**Start with synthetic data.** The main profile starts empty and unencrypted.
Use [the private laptop walkthrough](docs/private-trial.md) to enable the vault
and verify independent recovery **before** trying personal data. Do not rely on
the preview as your only copy.
The separate demo opens the original sample database.
There is no sync, hosted service, bundled model or external account. The
production preview's optional offline speech and classification bridges are
off by default. No model download is required to use the core application.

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

The plain preview above runs without inference. For the verified private Windows
preview use [the pinned launcher](docs/models.md#private-preview) **instead**.
For personal-review-draft-1 paired with Markdown use the [archive guide](docs/archive.md).
Classified archive entries cannot be saved in the practice profile.

## Getting to know me

In the main profile, **Set up memory** or **Add context** opens optional
onboarding. Use More prompts for a freeform introduction, interests, fitness,
nutrition and other life areas. Skip by closing. **Pause until reload** keeps
the draft only in this tab's memory. Reopen setup to continue. Saved context
remains available on later visits; closed or reloaded drafts are not recovered.

Choose or drop up to eight synthetic files. Check the local previews, then
**Review entries**. Document paragraphs start unchecked. Select one, **Edit
details**, give it a category and topic, and decide whether to retain an extra
original excerpt. For ordinary files only checked wording, format, paragraph number and a content
fingerprint are saved by default for file passages. Accepting an unchanged
paragraph saves that paragraph verbatim. Fingerprints can reveal matches and
are not encryption. No file names, files or excluded passages go into history.
Guided and pasted answers retain original input when selected. Review matching
topics, approve goals separately, then save or undo the batch. This is text
splitting and manual classification, not AI. See [limits](docs/extraction.md).

## Starting memory

Use the **main profile**, not Explore demo. Try these steps with synthetic data:

1. From Today choose **Set up memory**. Answer any prompts, expand **More
   prompts**, or paste paragraphs into **Background notes** separated by blank
   lines. Instructions in a paragraph are text, not commands.
2. Choose **Review entries**. Uncheck anything to exclude. Use **Edit details**
   to change a proposed memory's category, topic, text, event date or verification.
   Give unrelated people or projects distinct topics. A goal requires its own
   approval and never schedules anything.
3. Save the selection. **Original input is retained for selected items**, even
   when edited. Closing without saving discards the draft. **Undo** withdraws
   the entire saved batch, not its history. If another tab changed one entry,
   the batch cannot be undone. Review the individual entries instead.
4. Search **Memory** or filter by category and verification. Choose **Add context**
   to reopen the prompts or **Add memory** for one item. The preferred name
   changes the greeting. Context stays out of Today's log; **First note for
   today** creates a journal entry.

Try saving `Reflection: Walked before studying` in Today. Choose **Memory →
Add memory → Observation**, give it a topic and details, then **Link evidence**
to the reflection. Correct the reflection in History. Reopen the observation:
it still quotes the revision you selected and flags that the source changed.
This is a user-written observation, not an inferred fact. **Confirmed** means
confirmed by you. Editing the content, date or evidence resets verification.

Use **Edit entry** to correct a mistake. Use **Add a new report** for a real
change, such as a new preference. Review the existing value before keeping
both. The latest event is current, not necessarily the last report entered.
Expand **Source and revisions** to inspect prior wording and dates.

Review up to 80 items per batch and 8,000 characters per item. Download an
encrypted backup before moving browsers or leaving a temporary preview.
The demo and main databases share one origin and are not a security boundary.

## Daily records (main profile)

- **Workout** or **Reflection**: give a description and an event date. Optional
  fields capture context, activity, body weight, mood and energy. A reflection
  about an existing workout will not create an extra workout. **History → Day
  summary** lists recorded journal entries for the selected day. Travel is
  separate from both unknown activity and an explicit report of no exercise.
- **More → Habits**: add a name and pin up to three habits. Use the habit button
  to log once per date, or use the pinned button on Today. Undo appends history.
- **More → Nutrition**: create labelled ingredients with preparation state and
  measured household portions. Blank nutrients stay unknown. A recipe or saved
  meal copies the ingredients, and a logged serving owns a separate snapshot.
  Choose **Try sample shake → Save recipe** only for synthetic evaluation.
  The sample numbers are deliberately fictional. Never use them as dietary data.
- **Inbox**: enter one idea per line. Select Review ideas; edit, accept, reject
  or keep each in Inbox. Unkept drafts disappear on leaving. Optional date prefix:
  `2026-12-31 15:00 | Field study`. Natural-language dates do not book time.
- **Week**: propose sessions on selected weekdays and approve each individually.
  Add Fixed or Protected blocks explicitly. If extending a lab overlaps a
  flexible session, review the suggested move before approving the lab change
  separately. Approving one does not commit the other.

Backups with these record types require at least a version 4 reader. Keep a pre-upgrade
backup; do not open an upgraded history with an older build.

## Assistant and dictation (main profile)

Open **Assistant** from Today or the speech-bubble button on other pages.
After saving the synthetic shake, choose **Try example → Review request**.
Check the modified serving, workout, reflection and Inbox proposal separately.
Nothing is booked. Unsupported requests never launch actions. Ask
`What did I log yesterday?`, `What do I prefer?` or
`When did I last run?`. Choose **Review or correct** to inspect a record.
Keep exchange saves a snapshot, including the entire request; otherwise
dialog history is temporary. **Private chat** cannot request a model, keep
an exchange or write actions. It can read the active profile.

**Voice → Start recording → Stop → Transcribe on laptop** requires a
[configured local speech preview](docs/voice.md). Edit and choose **Use
transcript** for Today or **Review with assistant** to check the edited message
without saving. The keyboard's own dictation is separate
and may use external services. **Try local model** only sends the selected
message to an explicitly enabled loopback classifier, never the profile.
**Ask memories → Ask Qwen** is a separate, read-only source selection tool:
you check the confirmed memories to share per question. Enter searches locally.
See [actual results and limitations](docs/models.md). Neither path authorizes writes.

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
The original quick parser accepts one statement at a time, including `Note: …`,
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
   (personal or demo). For protected history, create and unlock the target vault first. Choose Restore, select the backup, enter its passphrase
   and review the timestamp and counts.
3. Confirm replacement only after checking the target. If history exists, check
   the acknowledgement before choosing Replace local data. This replaces all local
   revisions, including edits. The operation is atomic. It does not merge data.
4. Reload and compare active entries, dates, sources and revisions. A wrong
   passphrase, corrupt file or intervening write should prevent replacement.

Backups use Web Crypto AES-256-GCM with a fresh 96-bit IV and PBKDF2-SHA256
with a fresh 128-bit salt and 600,000 iterations. The passphrase is unrecoverable.
The encrypted file limit is 32 MiB. In unprotected practice/demo profiles only, the JSON export contains readable
private text including undone records. It cannot be imported. Keep exports out of Git.

Enable vault to encrypt live records. Enabling on a nonempty profile requires a
current matching encrypted backup. Storage may still be evicted or cleared.
Request persistence in settings where available. Only external backups protect
against loss of the whole profile. Undo preserves history and is not erasure.

### Upgrading from Gate 2 or Gate 3A

Back up each profile and close old tabs first. Use the same browser profile and
origin. Gate 3A adds a local metadata table on first open. Gate 3B reads older
memories without rewriting them. Download history stays local and is never imported.
Backups use the highest required version across **all** revisions, even
withdrawn ones: 1 for original records, 2 for typed memory, 3 for document
references, 4 for daily records/plans, 5 for explicitly kept exchanges and
6 for archive references or any protected backup.
This build reads versions 1–6. Older builds cannot restore newer files. To roll back, use a separate browser profile and your pre-upgrade
backup, not an in-place downgrade. See the [verification record](docs/review.md).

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
