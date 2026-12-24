import { latest, local, type Draft, type Row } from "./records";
import {
  profile,
  snapshotKey,
  uuid,
  write,
  type Journal,
  type Write,
} from "./store";

export const prompts = [
  {
    label: "Preferred name",
    hint: "What should the dashboard call you?",
    kind: "Context",
  },
  {
    label: "Current focus",
    hint: "What are you working on or learning?",
    kind: "Context",
  },
  {
    label: "Usual routine",
    hint: "What does a typical week look like?",
    kind: "Context",
  },
  {
    label: "Communication style",
    hint: "How do you prefer to receive help?",
    kind: "Preference",
  },
  {
    label: "Background notes",
    hint: "Paste notes here. Use a blank line between memories.",
    kind: "Context",
  },
  {
    label: "First note for today",
    hint: "Anything to capture in today’s log?",
    kind: "Note",
  },
] as const;
type Prompt = (typeof prompts)[number];
export type Answers = Partial<Record<Prompt["label"], string>>;
export function available(entries: Row[]) {
  return prompts.filter(
    (p) =>
      p.label === "Background notes" ||
      p.kind === "Note" ||
      !entries.some(
        (r) =>
          r.data.kind === p.kind &&
          r.data.topic.toLowerCase() === p.label.toLowerCase(),
      ),
  );
}
export function propose(answers: Answers, entries: Row[]) {
  const [day, time] = local();
  const proposed: Write[] = [];
  for (const { label, kind } of available(entries)) {
    const value = answers[label] ?? "";
    const parts =
      label === "Background notes" ? value.split(/\r?\n[ \t]*\r?\n/) : [value];
    for (const raw of parts) {
      const text = raw.trim();
      if (!text) continue;
      const topic = kind === "Note" ? "" : label;
      const data: Draft = { kind, text, topic, day, time };
      const matches = (r: { data: Draft }) =>
        r.data.kind === kind &&
        r.data.topic === topic &&
        r.data.text === text &&
        (kind !== "Note" || r.data.day === day);
      if (proposed.some(matches) || entries.some(matches)) continue;
      proposed.push({ op: uuid(), original: text, data, source: "Setup" });
    }
  }
  return proposed;
}
export function saveStarting(
  changes: Write[],
  expected: string,
  store: Journal = profile,
) {
  return store.transaction("rw", store.revisions, async () => {
    const rows = await store.revisions.toArray();
    if (
      !changes.length ||
      changes.some((c) => c.source !== "Setup" || c.previous)
    )
      throw Error("Select an entry to save.");
    if (changes.every((c) => rows.some((r) => r.op === c.op))) return;
    if (snapshotKey(rows) !== expected)
      throw Error("Your records changed. Return to the form and review again.");
    const active = latest(rows);
    for (const c of changes) {
      if (
        c.data.kind === "Context" &&
        c.data.topic !== "Background notes" &&
        active.some(
          (r) => r.data.kind === "Context" && r.data.topic === c.data.topic,
        )
      )
        throw Error("This topic is already saved. Edit it in Memory.");
      active.push(await write(c, store));
    }
  });
}
