import { local, newMemory, type Draft, type Row } from "./records";
import { uuid, type Write } from "./store";
import {
  comparable,
  digest,
  normalized,
  passages,
  sameDocument,
  similar,
  type ArchivePreview,
} from "./archive";
export type DocumentPreview = {
  name: string;
  format: NonNullable<Draft["document"]>["format"];
  text: string;
  bytes: number;
  items?: ArchivePreview["items"];
};
export async function readFiles(
  files: File[],
  prior: DocumentPreview[],
  extract: (file: File) => Promise<string | ArchivePreview>,
) {
  if (
    !files.length ||
    files.length + prior.length > 8 ||
    files.some((f) => !f.size || f.size > 5 * 2 ** 20) ||
    files.reduce(
      (n, f) => n + f.size,
      prior.reduce((n, p) => n + p.bytes, 0),
    ) >
      10 * 2 ** 20
  )
    throw Error(
      "Choose up to eight nonempty files of 5 MiB each, 10 MiB combined.",
    );
  const result = [...prior];
  let total = prior.reduce((n, p) => n + p.text.length, 0);
  for (const file of files) {
    const ext = file.name
      .match(/\.(txt|md|markdown|json|docx|pdf)$/i)?.[1]
      .toUpperCase();
    if (!ext) throw Error("Choose TXT, Markdown, JSON, text PDF or DOCX.");
    const extracted = await extract(file);
    const text =
      typeof extracted === "string" ? extracted.trim() : extracted.text;
    total += text.length;
    if (!text || total > 64000)
      throw Error("Use readable text up to 64,000 characters combined.");
    result.push({
      name: file.name,
      format: (ext === "MARKDOWN" ? "MD" : ext) as DocumentPreview["format"],
      text,
      ...(typeof extracted !== "string" && { items: extracted.items }),
      bytes: file.size,
    });
  }
  return result;
}
export async function fromDocuments(
  previews: DocumentPreview[],
  entries: Row[],
  proposals: Write[],
) {
  const [day, time] = local();
  const changes = [...proposals];
  let skipped = 0;
  const similarItems = new Map<string, string>();
  const saved = entries.flatMap((r) =>
    r.data.document ? [r.data.document] : [],
  );
  const seen = new Set(saved.map((d) => d.fingerprint));
  const texts = new Set(
    [...entries, ...changes]
      .flatMap((r) => [r.data.text, r.original])
      .map(normalized),
  );
  const prior = entries.filter(
    (r) => r.data.document?.format === "MD" || r.data.document?.archive,
  );
  // Prefer the validated, classified representation even if Markdown came first.
  for (const doc of [...previews].sort(
    (a, b) => Number(!!b.items) - Number(!!a.items),
  )) {
    const parts =
      doc.items?.map((item) => item.text) ??
      passages(doc.text, doc.format === "MD");
    if (parts.length > 80)
      throw Error("Select a shorter document (80 paragraphs maximum).");
    for (const [i, text] of parts.entries()) {
      if (text.length > 8000)
        throw Error(
          "A document paragraph exceeds 8,000 characters. Split it at blank lines first.",
        );
      const archive = doc.items?.[i].reference;
      const key =
        archive || doc.format === "MD" ? comparable(text) : normalized(text);
      const fingerprint = await digest(key);
      const ref = { format: doc.format, fingerprint, archive };
      // Source and summary remain alternatives in a single review, but never
      // allow a later import to duplicate an already-kept representation.
      if (
        seen.has(fingerprint) ||
        texts.has(normalized(text)) ||
        saved.some((d) => sameDocument(d, ref)) ||
        (doc.format === "MD" &&
          changes.some(
            (c) => c.data.document && sameDocument(c.data.document, ref),
          ))
      ) {
        skipped++;
        continue;
      }
      if (changes.length >= 80)
        throw Error("Review at most 80 proposals at once.");
      seen.add(fingerprint);
      texts.add(normalized(text));
      const op = uuid();
      if (archive || doc.format === "MD") {
        const match = [...prior, ...changes].find(
          (c) =>
            c.data.document &&
            (archive
              ? c.data.document.format === "MD"
              : !!c.data.document.archive) &&
            similar(c.data.text, text),
        );
        if (match) similarItems.set(op, match.data.text);
      }
      changes.push({
        op,
        original: text,
        source: "Setup",
        data: {
          text,
          day: archive?.source_date ?? day,
          time: archive ? null : time,
          kind: "Context",
          memory: newMemory("Background"),
          topic: "Background notes",
          document: {
            format: doc.format,
            part: i + 1,
            fingerprint,
            ...(archive && { archive }),
            quoted: false,
            edited: false,
          },
        },
      });
    }
  }
  return { changes, skipped, similarItems };
}
export function retention(c: Write): Write {
  const doc = c.data.document;
  if (!doc) return c;
  return {
    ...c,
    original: doc.quoted ? c.original : "Document excerpt not retained",
    data: {
      ...c.data,
      document: { ...doc, edited: c.original !== c.data.text.trim() },
    },
  };
}
