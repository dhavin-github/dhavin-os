# Local document extraction

## Acceptance contract

The file picker and desktop drop zone pass a selected browser File to
`extract(file)`. The returned promise yields only reviewable plain text or a
fixed, user-facing error. The extractor has no store, model, analytics, URL
input or save capability.

| Synthetic case | Required result |
| --- | --- |
| UTF-8 text, Markdown or JSON with URLs and imperative wording | Show literal text, never render HTML, dereference links or invoke commands. |
| Nested JSON arrays and objects | Keep labels and scalar values, reject broken, empty or excessive structure. |
| DOCX with an external hyperlink | Read only the main document's text; never load relationship targets or embedded media. |
| Text PDF in a warmed, offline browser | Extract readable text using the local worker without rendering, script handling or model calls. |
| Empty, unsupported, truncated, encrypted or oversize input | Refuse without saving, logging document content or reporting success. |
| DOCX with macros, malformed XML, a DTD, oversized expansion or ambiguous ZIP layout | Refuse before proposing any text. |
| Repeated file or conflicting statement | Reconcile in the separate review layer, not in the extractor. |

## Scope and resource limits

- Work in an isolated browser profile with **synthetic** documents. Maximum 8
  files, 5 MiB each, 10 MiB total. Extract sequentially. At most 64,000
  extracted characters combined, 80 proposals, 8,000 characters per passage.
  Split larger documents at source. The import is not a backup reader.
- Text and Markdown are UTF-8, not rendered. Except for the separately validated [personal review draft](archive.md), JSON objects and arrays become
  path/value lines. Nulls, empty strings and empty containers are omitted;
  numbers use JavaScript precision. Quote precise identifiers and amounts.
  JSON is for review, not lossless archival: duplicate keys resolve to the last
  value. Limit text input to 256,000 decoded characters; JSON to 12 nested
  levels and 4,000 nodes. Reject binary controls and directional overrides.
- Read up to 50 PDF pages in order, streaming text from a same-origin worker.
  No viewer, script sandbox, annotations, form rendering, network font maps,
  rasterization or OCR. Images and scans may yield no text; page order and
  multi-column reading order need manual checking. Passwords are not requested.
- For DOCX, check ZIP structure and filenames in strict mode. Reject more than
  512 entries, encrypted entries, symlinks, embedded objects, binary/macro
  parts or ActiveX. Decompress only the content-type manifest (128 KiB) and
  main document (2 MiB), with declared and observed size checks and CRC.
  Reject DTDs, entities declared in the document and processing instructions.
  Walk WordprocessingML text, paragraph breaks, tabs and line breaks in an inert
  XML document. Never attach its nodes or read relationship targets, metadata,
  headers, footers or attached images. This is not a layout or redaction tool:
  hidden text may surface. Inspect every passage before accepting it.
- Terminate each PDF or ZIP worker after 15 seconds or on completion. This is
  not a hard process memory quota. Complex, damaged, deceptive or unsupported
  documents can still fail, yield incomplete text or consume browser memory;
  use small, trusted files. No extracted markup is passed to a renderer.

## Dependency review

Reviewed against the installed packages on 2026-12-27. Both versions are
pinned in the project lockfile. Production dependency audit reported no
known vulnerabilities at installation; this cannot guarantee safety.

- [Mozilla PDF.js](https://github.com/mozilla/pdf.js/releases), npm
  `pdfjs-dist` 6.5.438, [Apache-2.0](https://github.com/mozilla/pdf.js/blob/master/LICENSE).
  Mozilla [supports the npm distribution](https://github.com/mozilla/pdf.js/discussions/18458).
  The pinned release is newer than the fix in the
  [viewer scripting advisory](https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j).
  Load only the extraction API and matching bundled worker. Do not enable a
  script viewer, remote worker or weaken the production CSP for this feature.
- [zip.js](https://github.com/gildas-lormeau/zip.js), npm
  `@zip.js/zip.js` 2.29.0, [BSD-3-Clause](https://github.com/gildas-lormeau/zip.js/blob/master/LICENSE).
  Use its native-stream core, not a filesystem extractor, network reader,
  WASM decoder or HTML converter. Requires browser support for raw Deflate.
- Before distributing updates, include both license notices, check the
  upstream advisories and npm audit, and rerun the document unit suite and
  production offline file-selection tests. Keep worker assets in the precache.
