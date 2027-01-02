import { isMemory, latest, memoryOf, topicKey, type Row } from "./records";
import { memoryPassage, refs, type Passage } from "./conversation";

export type Source = {
  op: string;
  revision: number;
  // Presentation only. Never spread a Source into an inference request.
  archiveLabel?: string;
  passage: Omit<Passage, "ref">;
};

export function confirmedSources(entries: Row[]): Source[] {
  const current = latest(entries);
  const active = new Set(current.map((row) => row.op));
  const seen = new Set<string>();
  const sources: Source[] = [];
  for (const row of current) {
    if (!isMemory(row.data)) continue;
    // Resolve supersession before checking consent: a newer unverified report
    // must never silently reactivate a previous confirmed one.
    const key = topicKey(row.data) ?? row.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const { category, verification, evidence } = memoryOf(row.data);
    if (
      row.source === "Sample" ||
      verification !== "Confirmed" ||
      evidence.some((op) => !active.has(op))
    )
      continue;
    const { topic, text, day } = row.data;
    const passage = { topic, text, day, category, verification } as const;
    const archive = row.data.document?.archive;
    if (memoryPassage.safeParse({ ...passage, ref: refs[0] }).success)
      sources.push({
        op: row.op,
        revision: row.rev,
        passage,
        archiveLabel: archive
          ? "Archive status: " +
            archive.status +
            " · Date context: " +
            (archive.date_context ?? "Not specified") +
            " · Sensitivity: " +
            archive.sensitivity
          : undefined,
      });
  }
  return sources;
}

export function selectPassages(sources: Source[], ops: string[]): Passage[] {
  if (ops.length > refs.length || new Set(ops).size !== ops.length)
    throw Error("Invalid selection.");
  return ops.map((op, i) => {
    const source = sources.find((item) => item.op === op);
    if (!source) throw Error("Memory changed.");
    return { ...source.passage, ref: refs[i] };
  });
}
