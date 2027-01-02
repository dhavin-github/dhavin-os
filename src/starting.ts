import { comparable, sameDocument } from "./archive";
import {
  draftSchema,
  latest,
  local,
  memoryOf,
  newMemory,
  sameTopic,
  type Draft,
  type Row,
} from "./records";
import {
  profile,
  snapshotKey,
  uuid,
  writeIn,
  type Journal,
  type Write,
} from "./store";

const basic = [
  {
    label: "Preferred name",
    category: "Fact",
    hint: "What should the dashboard call you?",
    kind: "Context",
  },
  {
    label: "Current focus",
    category: "Priority",
    hint: "What are you working on or learning?",
    kind: "Context",
  },
  {
    label: "Usual routine",
    category: "Routine",
    hint: "What does a typical week look like?",
    kind: "Context",
  },
  {
    label: "Communication style",
    category: "Preference",
    hint: "How do you prefer to receive help?",
    kind: "Preference",
  },
  {
    label: "Background notes",
    category: "Background",
    hint: "Paste notes here. Use a blank line between memories.",
    kind: "Context",
  },
  {
    label: "First note for today",
    category: null,
    hint: "Anything to capture in today’s log?",
    kind: "Note",
  },
] as const;
const additional = [
  {
    label: "Personal introduction",
    hint: "Introduce yourself in your own words",
    kind: "Context",
    category: "Background",
  },
  {
    label: "Fitness",
    hint: "Activities you enjoy",
    kind: "Context",
    category: "Routine",
  },
  {
    label: "Nutrition",
    hint: "Food and meal preferences",
    kind: "Preference",
    category: "Preference",
  },
  {
    label: "Interests",
    hint: "What draws your attention?",
    kind: "Context",
    category: "Background",
  },
  {
    label: "Personal fact",
    hint: "Something useful to know about you",
    kind: "Context",
    category: "Fact",
  },
  {
    label: "Important person",
    hint: "Who matters to you and why?",
    kind: "Context",
    category: "Person",
  },
  {
    label: "Current project",
    hint: "What are you making or working on?",
    kind: "Context",
    category: "Project",
  },
  {
    label: "Learning and courses",
    hint: "What are you studying?",
    kind: "Context",
    category: "Learning",
  },
  {
    label: "Career",
    hint: "Work or professional background",
    kind: "Context",
    category: "Career",
  },
  {
    label: "Academics",
    hint: "School, college or qualifications",
    kind: "Context",
    category: "Academics",
  },
  {
    label: "Long-term goal",
    hint: "A direction you want to remember, not a schedule",
    kind: "Context",
    category: "Goal",
  },
  {
    label: "Significant experience",
    hint: "What happened and why did it matter?",
    kind: "Context",
    category: "Experience",
  },
  {
    label: "A past event",
    hint: "A specific moment to remember",
    kind: "Context",
    category: "Episode",
  },
  {
    label: "Behavioural observation",
    hint: "A pattern you noticed. Link journal evidence in review.",
    kind: "Context",
    category: "Observation",
  },
] as const;
export const prompts = [
  ...basic.map((p) => ({ ...p, more: false })),
  ...additional.map((p) => ({ ...p, more: true })),
];
type Prompt = (typeof prompts)[number];
export type Answers = Partial<Record<Prompt["label"], string>>;
export function available(entries: Row[]) {
  return prompts.filter(
    (p) =>
      ![
        "Preferred name",
        "Current focus",
        "Usual routine",
        "Communication style",
      ].includes(p.label) ||
      !entries.some(
        (r) =>
          r.data.kind === p.kind &&
          r.data.topic.toLowerCase() === p.label.toLowerCase(),
      ),
  );
}
function duplicate(a: Draft, b: Draft) {
  if (
    a.document &&
    b.document &&
    (sameDocument(a.document, b.document) ||
      ((a.document.archive || b.document.archive) &&
        comparable(a.text) === comparable(b.text)))
  )
    return true;
  return (
    a.kind === b.kind &&
    a.topic.toLowerCase() === b.topic.toLowerCase() &&
    memoryOf(a).category === memoryOf(b).category &&
    a.text.trim() === b.text.trim() &&
    (a.kind !== "Note" || a.day === b.day)
  );
}
export function propose(
  answers: Answers,
  entries: Row[],
  fields = available(entries),
) {
  const [day, time] = local();
  const proposed: Write[] = [];
  for (const { label, kind, category } of fields) {
    const value = answers[label] ?? "";
    const parts =
      label === "Background notes" ? value.split(/\r?\n[ \t]*\r?\n/) : [value];
    for (const raw of parts) {
      const text = raw.trim();
      if (!text) continue;
      const topic = kind === "Note" ? "" : label;
      const data: Draft = {
        kind,
        text,
        topic,
        day,
        time,
        ...(category && { memory: newMemory(category) }),
      };
      const matches = (r: { data: Draft }) => duplicate(r.data, data);
      if (proposed.some(matches) || entries.some(matches)) continue;
      proposed.push({ op: uuid(), original: text, data, source: "Setup" });
      if (proposed.length > 80)
        throw Error("Review up to 80 items at once. Try a smaller batch.");
    }
  }
  return proposed;
}

// Only compensate the original Setup revisions. If any one has changed,
// write() rejects its stale parent and Dexie rolls back the whole batch.
export function undoStarting(ops: string[], store = profile) {
  return store.atomic((state) => {
    if (
      store.demo ||
      !ops.length ||
      ops.length > 80 ||
      new Set(ops).size !== ops.length
    )
      throw Error("Invalid starting batch.");
    for (const previous of ops.map((op) =>
      state.rows.find((r) => r.op === op),
    )) {
      if (previous?.source !== "Setup" || previous.rev !== 1)
        throw Error("Starting entries have changed.");
      writeIn(
        {
          previous,
          data: previous.data,
          original: "Undo",
          source: "Undo",
          op: uuid(),
        },
        store,
        state,
      );
    }
  });
}
export function saveStarting(
  changes: Write[],
  expected: string,
  store: Journal = profile,
) {
  return store.atomic((state) => {
    const rows = state.rows;
    if (
      store.demo ||
      !changes.length ||
      changes.length > 80 ||
      new Set(changes.map((c) => c.op)).size !== changes.length ||
      changes.some((c) => c.source !== "Setup" || c.previous)
    )
      throw Error("Select an entry to save.");
    const repeated = changes.filter((c) => rows.some((r) => r.op === c.op));
    if (repeated.length) {
      if (
        repeated.length === changes.length &&
        repeated.every((c) => {
          const saved = rows.find((r) => r.op === c.op)!;
          return (
            saved.source === "Setup" &&
            saved.original === c.original &&
            JSON.stringify(saved.data) ===
              JSON.stringify(draftSchema.parse(c.data))
          );
        })
      )
        return;
      throw Error("These review IDs were already used. Review again.");
    }
    if (snapshotKey(rows) !== expected)
      throw Error("Your records changed. Return to the form and review again.");
    const active = latest(rows);
    const selected: Draft[] = [];
    for (const c of changes) {
      const data = draftSchema.parse(c.data);
      if (!["Context", "Preference", "Note"].includes(data.kind))
        throw Error("Unsupported starting entry.");
      if (
        active.some((r) => duplicate(r.data, data)) ||
        selected.some((d) => duplicate(d, data))
      )
        throw Error(
          "This entry is already included. Edit or deselect the duplicate.",
        );
      if (selected.some((d) => sameTopic(d, data)))
        throw Error(
          "Use distinct topics or save one report per topic at a time.",
        );
      selected.push(data);
      writeIn({ ...c, data }, store, state);
    }
  });
}
