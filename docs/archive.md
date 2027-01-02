# Review a starting-memory archive

The **personal-review-draft-1** adapter runs in the browser. It is an import
review, not a backup restore. Its fixtures are synthetic. No personal archive or
Markdown document was inspected to define this contract.

## Walkthrough

1. In **Data & privacy**, enable the vault and unlock it. A plaintext profile
   can preview an archive but cannot save its items. Use a disposable, empty
   profile and the synthetic example below to test this.
2. Open **Set up memory** or **Add context**. Choose the JSON file and, if
   desired, its Markdown counterpart. Review source wording and labels in the
   expandable preview. No document, file name or path is saved on selection.
3. Choose **Review entries**. Each archive item starts unchecked. Review the
   source date, sensitivity, status, review cue and links. Choose a summary or
   its source, not both. A link is a reference, **not** permission to import
   another passage. Review similar wording before confirming it is distinct.
4. Select only what to keep. Edit the wording as needed. A separate original
   excerpt is opt-in. **Save** commits the selected entries together; an
   intervening change requires fresh review. Open a saved memory's **Source
   and revisions** to inspect its context. Batch undo leaves original
   revisions in encrypted history; it does not erase them.

### Synthetic JSON

```json
{
  "format": "personal-review-draft-1",
  "source_date": "2024-01-05",
  "sensitivity": "Private",
  "source_intro": "An example for testing.",
  "source_sections": {
    "sky": {
      "title": "Sky watching",
      "text": "I might visit a synthetic observatory someday.",
      "sensitivity": "Restricted"
    },
    "past": "I collected star charts as a child."
  },
  "derived_summaries": [
    {
      "id": "idea",
      "sections": ["sky"],
      "status": "Tentative plan",
      "date_context": "Possibly 2037",
      "summary": "Considering an observatory visit.",
      "review_when": "After summer",
      "related": ["early"]
    },
    {
      "id": "early",
      "sections": ["past"],
      "status": "Historical",
      "date_context": "Childhood",
      "summary": "Former star chart collection.",
      "review_when": null,
      "related": []
    }
  ],
  "timeline": [
    { "date": "2019-02-03", "event": "Joined a club.", "sections": ["past"] }
  ],
  "journal_provenance": {
    "source": "Synthetic example notebook",
    "verified": false
  }
}
```

Counterpart Markdown:

```md
## Sky watching

- **I might visit a synthetic observatory someday.**

## Childhood

I collected star charts as a child.
```

## Validation and retention

- The optional version marker can be `format`, `schema` or `version` and must match exactly when supplied. All seven data
  fields are required. Recognized but invalid archives never fall back to
  generic JSON path/value extraction. Use an ISO calendar source date from
  1900 through today in India. Future plans belong in the wording and date
  context, not the report's source date.
- Section sources may be an ID-to-text map or an array. An array uses
  `id`/`section_id` or its one-based position. A section object can supply
  `title` or `heading`, one of `text`, `body`, `content`, `paragraphs` (text
  or a list of paragraphs), and an optional sensitivity label. Sensitivities
  may be strings or lists of labels. Summaries inherit both archive and
  linked-section classifications; an item label cannot silently downgrade them.
- Summary IDs must be unique. `sections` is a nonempty array of source IDs;
  `related` names summary or section IDs. String and nonnegative integer IDs
  are accepted. Missing or repeated links fail validation. Status is required.
  Date context and review cue may be a string or null. The introduction may
  be empty. Timeline and journal provenance accept text, a flat labeled
  object (scalar fields or scalar arrays), a list of these or null. An event
  is reviewed together, not as isolated day, status and text fragments.
- An approved item starts as an **unverified Background** report with the
  source date and no inferred time. Status and historical/future context are
  preserved as provenance, not commands, verified facts, reminders, goals,
  activities, journal evidence or scheduled tasks. Verification and explicit
  goal approval are separate user decisions. A timeline item or provenance
  note is only imported when selected.
- Stored provenance includes item type and ID, source date, labels, link IDs,
  text fingerprint and, for source matching, hashes of the linked source
  wording. These identifiers and hashes are sensitive too. No unmatched source
  text is copied into another item. The original wording of a selected item
  is only kept separately when its excerpt option is checked. Vault profiles export encrypted backups only.
- Matching uses Unicode NFC, case, whitespace, common Markdown heading, list
  and emphasis conventions and SHA-256 fingerprints. The structured version
  wins over identical Markdown in either selection order. A summary retains
  source fingerprints even after editing or backup recovery. Different
  summaries can share a source. Similar wording is a review hint, not proof:
  unrelated phrasing, translations and older differently formatted imports
  may still need manual comparison. Do not assume automatic semantic matching.
- The [document limits](./extraction.md) still apply: 8 files, 5 MiB each,
  10 MiB total, 64,000 extracted characters combined, 80 review items and
  8,000 characters per item. The compact JSON representation counts toward
  the character limit. JSON depth and node limits also apply. Archive links,
  statuses and dates stay bounded. Unrecognized forms fail without echoing
  file contents; check a synthetic structural example before changing an
  adapter. Never put a personal source file or export in the repository.

Checks: [archive unit cases](../tests/archive.test.ts) and [browser review
flows](../tests/archive.spec.ts). The latter use generated in-memory files,
not a real microphone, model or personal document.
