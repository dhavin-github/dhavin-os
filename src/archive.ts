import { z } from "zod";
import { local } from "./calendar";
import { ImportError, checkLength } from "./imports/limits";

const version = "personal-review-draft-1";
const unsafe =
  /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/;
const phrase = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !unsafe.test(s));
const identifier = phrase(128).refine((s) => !/[\r\n]/.test(s));
const identifiers = z
  .array(identifier)
  .max(80)
  .refine((ids) => new Set(ids).size === ids.length);
const sourceDate = z.iso.date().refine((s) => s >= "1900-01-01");
const context = phrase(500).nullable();
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);

// Only the reviewed item's provenance goes into the immutable document reference.
// Section text, neighboring summaries and the original file stay out of it.
export const archiveSchema = z
  .strictObject({
    format: z.literal(version),
    kind: z.enum(["summary", "section", "intro", "timeline", "provenance"]),
    id: identifier,
    title: phrase(256).optional(),
    source_date: sourceDate,
    sensitivity: phrase(500),
    sections: identifiers,
    status: phrase(128),
    date_context: context,
    review_when: context,
    related: identifiers,
    sourceFingerprints: z
      .array(fingerprint)
      .max(80)
      .refine((hashes) => new Set(hashes).size === hashes.length),
  })
  .refine((a) =>
    a.kind === "summary"
      ? a.sections.length > 0 && a.sourceFingerprints.length > 0
      : a.kind === "section"
        ? a.sourceFingerprints.length > 0
        : !a.sourceFingerprints.length,
  );

export type ArchiveReference = z.infer<typeof archiveSchema>;
export type ArchiveItem = { text: string; reference: ArchiveReference };
export type ArchivePreview = { text: string; items: ArchiveItem[] };

export function archiveDetails(a: ArchiveReference) {
  return [
    "Personal review · " + a.kind + " " + a.id,
    a.title,
    a.sensitivity,
    "Source " + a.source_date,
    a.status,
    a.date_context && "Date context: " + a.date_context,
    a.review_when && "Review when: " + a.review_when,
    a.sections.length && "Sections: " + a.sections.join(", "),
    a.related.length && "Related: " + a.related.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function normalized(text: string) {
  return text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}
// Strip presentation, not link destinations, negation, numbers or punctuation.
// This is a comparison key, never the wording saved or shown to the user.
export function comparable(text: string) {
  return normalized(
    text
      .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d+[.)])[ \t]+/gm, "")
      .replace(/(\*\*|__|~~)([^\r\n]+?)\1/g, "$2"),
  );
}
export async function digest(text: string) {
  const bytes = new TextEncoder().encode(text);
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
// Headings provide context, not standalone memories. Do not render Markdown.
export function passages(text: string, markdown: boolean) {
  return text
    .split(
      markdown
        ? /\r?\n[ \t]*\r?\n|(?=^#{1,6}[ \t])|(?=^[ \t]*[-*+][ \t]+)/m
        : /\r?\n[ \t]*\r?\n/,
    )
    .map((s) =>
      markdown
        ? s.replace(/^#{1,6}[ \t]+[^\r\n]*(?:\r?\n|$)/, "").trim()
        : s.trim(),
    )
    .filter(Boolean);
}

// Exact cross-format matches are rejected again in the save transaction.
// Two different summaries may legitimately refer to the same source.
type DocumentKey = {
  fingerprint: string;
  format: string;
  archive?: ArchiveReference;
};
export function sameDocument(a: DocumentKey, b: DocumentKey) {
  const covered = (source: DocumentKey, item: DocumentKey) =>
    (item.format === "MD" || item.archive?.kind === "section") &&
    !!source.archive?.sourceFingerprints.includes(item.fingerprint);
  return a.fingerprint === b.fingerprint || covered(a, b) || covered(b, a);
}

// Similar wording alone is never sufficient to discard an item.
export function similar(a: string, b: string) {
  const tokens = (s: string) => new Set(comparable(s).match(/[\p{L}\p{N}]+/gu));
  const left = tokens(a),
    right = tokens(b);
  const small = Math.min(left.size, right.size);
  if (small < 4) return false;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared++;
  return (
    shared / small >= 0.8 && shared / Math.max(left.size, right.size) >= 0.5
  );
}

const sourceId = z.union([identifier, z.int().nonnegative().transform(String)]);
const sourceLinks = z.array(sourceId).pipe(identifiers);
const text = phrase(8000);
const body = z.union([
  text,
  z
    .array(text)
    .min(1)
    .max(80)
    .transform((parts) => parts.join("\n\n"))
    .pipe(text),
]);
const classification = z.union([
  phrase(500),
  z
    .array(phrase(128))
    .min(1)
    .max(20)
    .transform((s) => s.join(" · "))
    .pipe(phrase(500)),
]);
const optionalContext = z
  .union([context, z.literal("")])
  .transform((v) => v || null);
const summary = z.strictObject({
  id: sourceId,
  sections: sourceLinks,
  status: phrase(128),
  date_context: optionalContext,
  summary: text,
  review_when: optionalContext,
  related: sourceLinks,
  sensitivity: classification.optional(),
});
const section = z.strictObject({
  id: sourceId.optional(),
  section_id: sourceId.optional(),
  title: phrase(256).optional(),
  heading: phrase(256).optional(),
  text: body.optional(),
  body: body.optional(),
  content: body.optional(),
  paragraphs: body.optional(),
  sensitivity: classification.optional(),
});
const source = z.union([body, section]);
const input = z.strictObject({
  format: z.literal(version).optional(),
  schema: z.literal(version).optional(),
  version: z.literal(version).optional(),
  source_date: sourceDate,
  sensitivity: classification,
  source_intro: body
    .nullable()
    .or(z.literal(""))
    .or(z.tuple([]).transform(() => null)),
  source_sections: z.union([
    z.array(source).max(80),
    z.record(identifier, source),
  ]),
  derived_summaries: z.array(summary).max(80),
  timeline: z.unknown().nonoptional(),
  journal_provenance: z.unknown().nonoptional(),
});

function invalid(): never {
  throw new ImportError(
    "Invalid personal-review-draft-1 archive. Check the format, dates, IDs, section links, fields and import limits.",
  );
}

function sectionList(value: z.infer<typeof input>["source_sections"]) {
  const sections = new Map<
    string,
    { text: string; sensitivity?: string; title?: string }
  >();
  for (const [key, v] of Object.entries(value)) {
    const row = typeof v === "string" ? { text: v } : v;
    const fallback = Array.isArray(value) ? String(Number(key) + 1) : key;
    const id = row.id ?? row.section_id ?? fallback;
    const contents = [row.text, row.body, row.content, row.paragraphs].filter(
      (s): s is string => !!s,
    );
    if (
      sections.has(id) ||
      contents.length !== 1 ||
      (row.id && row.section_id && row.id !== row.section_id) ||
      (!Array.isArray(value) && id !== key)
    )
      return invalid();
    sections.set(id, {
      text: contents[0],
      sensitivity: row.sensitivity,
      title: row.title ?? row.heading,
    });
  }
  return sections;
}

// Timeline and journal provenance have no prescribed item schema. Offer each
// complete event as inert context rather than turning date and status into facts.
const scalar = z.union([phrase(8000), z.boolean(), z.int(), z.null()]);
const field = z.union([scalar, z.array(scalar).max(80)]);
function supporting(value: unknown) {
  if (value && typeof value === "object" && !Object.keys(value).length)
    return [];
  const values =
    value === null || value === ""
      ? []
      : Array.isArray(value)
        ? value
        : [value];
  return values.map((v, index) => {
    if (typeof v === "string")
      return { id: String(index + 1), text: text.parse(v) };
    if (!v || typeof v !== "object" || Array.isArray(v)) return invalid();
    const obj = v as Record<string, unknown>;
    const lines = Object.entries(obj).map(([label, part]) => {
      const list = field.parse(part);
      return (
        identifier.parse(label) +
        ": " +
        (Array.isArray(list) ? list.join(", ") : String(list))
      );
    });
    return {
      id: sourceId.parse(obj.id ?? index + 1),
      text: text.parse(lines.join("\n")),
      sections: sourceLinks.optional().parse(obj.sections),
      related: sourceLinks.optional().parse(obj.related),
      sensitivity: classification.optional().parse(obj.sensitivity),
      status: phrase(128).optional().parse(obj.status),
      date_context: optionalContext
        .optional()
        .parse(obj.date_context ?? obj.date),
      review_when: optionalContext.optional().parse(obj.review_when),
    };
  });
}

export function isArchive(root: object) {
  const raw = root as Record<string, unknown>;
  return (
    [raw.format, raw.version, raw.schema].some(
      (s) => typeof s === "string" && s.startsWith("personal-review-"),
    ) ||
    "source_sections" in raw ||
    "derived_summaries" in raw
  );
}

// A recognized, malformed or unsupported personal archive must never fall back
// to generic JSON flattening (e.g. one unqualified "tentative" per memory).
export async function readArchive(
  root: object,
): Promise<ArchivePreview | undefined> {
  if (!isArchive(root)) return;
  const raw = root as Record<string, unknown>;
  const markers = [raw.format, raw.version, raw.schema];
  // The seven-field draft can also be delivered without a version tag.
  // Never infer a downgrade when a version was explicitly supplied.
  if (markers.some((tag) => tag !== undefined && tag !== version))
    return invalid();
  try {
    let nodes = 0;
    function inspect(value: unknown, depth: number) {
      if (++nodes > 4000 || depth > 12) return invalid();
      if (typeof value === "string" && unsafe.test(value)) return invalid();
      if (value && typeof value === "object") {
        for (const [key, part] of Object.entries(value)) {
          if (unsafe.test(key) || key === "__proto__") return invalid();
          inspect(part, depth + 1);
        }
      }
    }
    inspect(root, 0);
    const serialized = JSON.stringify(root);
    checkLength(serialized);
    const doc = input.parse(root);
    if (doc.source_date > local()[0]) return invalid();
    const sections = sectionList(doc.source_sections);
    if (sections.size + doc.derived_summaries.length > 80)
      throw new ImportError("Review at most 80 archive items at once.");
    const ids = new Set(doc.derived_summaries.map((s) => s.id));
    if (ids.size !== doc.derived_summaries.length) return invalid();
    const items: ArchiveItem[] = [];
    const unique = new Set<string>();
    const hashes = new Map<string, string[]>();
    for (const [id, v] of sections) {
      const keys = new Set([v.text, ...passages(v.text, true)].map(comparable));
      if (keys.size > 80) return invalid();
      hashes.set(id, await Promise.all([...keys].map(digest)));
    }
    type Extra = Partial<
      Pick<
        ArchiveReference,
        | "status"
        | "title"
        | "sections"
        | "related"
        | "sensitivity"
        | "date_context"
        | "review_when"
      >
    >;
    function add(
      kind: ArchiveReference["kind"],
      id: string,
      wording: string,
      extra: Extra = {},
    ) {
      if (items.length >= 80)
        throw new ImportError("Review at most 80 archive items at once.");
      const key = kind + ":" + id;
      const references = extra.sections ?? [];
      if (
        unique.has(key) ||
        references.some((ref) => !sections.has(ref)) ||
        extra.related?.some((ref) => !ids.has(ref) && !sections.has(ref))
      )
        return invalid();
      unique.add(key);
      const labels = [
        doc.sensitivity,
        extra.sensitivity,
        ...references.map((ref) => sections.get(ref)?.sensitivity),
      ];
      const reference = archiveSchema.parse({
        format: version,
        kind,
        id,
        source_date: doc.source_date,
        ...(extra.title && { title: extra.title }),
        sensitivity: [...new Set(labels.filter(Boolean))].join(" · "),
        sections: references,
        status: extra.status ?? "Source context",
        date_context: extra.date_context ?? null,
        review_when: extra.review_when ?? null,
        related: extra.related ?? [],
        sourceFingerprints:
          kind === "summary"
            ? [...new Set(references.flatMap((ref) => hashes.get(ref)!))]
            : kind === "section"
              ? hashes.get(id)
              : [],
      });
      items.push({ text: wording, reference });
    }
    for (const s of doc.derived_summaries) add("summary", s.id, s.summary, s);
    for (const [id, s] of sections)
      add("section", id, s.text, {
        sensitivity: s.sensitivity,
        title: s.title,
      });
    if (doc.source_intro) add("intro", "intro", doc.source_intro);
    for (const t of supporting(doc.timeline)) add("timeline", t.id, t.text, t);
    for (const p of supporting(doc.journal_provenance))
      add("provenance", p.id, p.text, p);
    if (!items.length) return invalid();
    return { text: serialized, items };
  } catch (e) {
    if (e instanceof ImportError) throw e;
    return invalid();
  }
}
