import { local, newMemory, type Draft, type Row } from "./records";
import { uuid, type Write } from "./store";
export type DocumentPreview = {
  name: string;
  format: NonNullable<Draft["document"]>["format"];
  text: string;
  bytes: number;
};
export async function readFiles(
  files: File[],
  prior: DocumentPreview[],
  extract: (file: File) => Promise<string>,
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
    const text = (await extract(file)).trim();
    total += text.length;
    if (!text || total > 64000)
      throw Error("Use readable text up to 64,000 characters combined.");
    result.push({
      name: file.name,
      format: (ext === "MARKDOWN" ? "MD" : ext) as DocumentPreview["format"],
      text,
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
  const seen = new Set(
    [...entries, ...changes].map((r) => r.data.document?.fingerprint),
  );
  const texts = new Set(
    [...entries, ...changes]
      .flatMap((r) => [r.data.text, r.original])
      .map(normalize),
  );
  for (const doc of previews) {
    const parts = doc.text
      .split(/\r?\n[ \t]*\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 80)
      throw Error("Select a shorter document (80 paragraphs maximum).");
    for (const [i, text] of parts.entries()) {
      if (text.length > 8000)
        throw Error(
          "A document paragraph exceeds 8,000 characters. Split it at blank lines first.",
        );
      const fingerprint = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(normalize(text)),
          ),
        ),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (seen.has(fingerprint) || texts.has(normalize(text))) {
        skipped++;
        continue;
      }
      if (changes.length >= 80)
        throw Error("Review at most 80 proposals at once.");
      seen.add(fingerprint);
      texts.add(normalize(text));
      changes.push({
        op: uuid(),
        original: text,
        source: "Setup",
        data: {
          text,
          day,
          time,
          kind: "Context",
          memory: newMemory("Background"),
          topic: "Background notes",
          document: {
            format: doc.format,
            part: i + 1,
            fingerprint,
            quoted: false,
            edited: false,
          },
        },
      });
    }
  }
  return { changes, skipped };
}
function normalize(s: string) {
  return s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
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
