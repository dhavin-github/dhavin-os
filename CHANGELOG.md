# Changelog

## Unreleased — Gate 3A

- Wait for confirmed writes before reload and offline restart checks. Use short,
  disposable Chromium profile paths on Windows and show pending journal saves.
- Add local backup request history and storage estimates without rewriting
  existing revisions. Show changes since the last encrypted download request.
- Validate history before encryption, compare matching files without replacing
  data, require acknowledgement for nonempty replacements, and reject profile
  mismatches or conflicting operation IDs in the storage layer.
- Exercise v1 upgrades, failed writes, cross-tab review invalidation, both
  profile boundaries, keyboard recovery and an encrypted personal round trip.

## Unreleased — Gate 2

- Added a local synthetic profile, dashboard, history and versioned preferences.
- Added manual entries, supported commands, corrections and undo.
- Added offline app assets, encrypted backups and readable JSON export.
- Fixed zero-duration workout handling, preference topic changes during correction,
  keyboard focus and accessible names for nested dialogs.
- Added browser process restart, rollback and cross-profile recovery tests.

## Unreleased — Starting memory

- Separated the empty local profile from the original demo database.
- Added optional guided questions, pasted paragraphs and selective review.
- Added a personal greeting and editable background context in Memory.
- Guarded restore against loading demo backups into the main profile and vice versa.
