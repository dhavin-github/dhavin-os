import Dexie, { type Table } from "dexie";
import {
  dayOffset,
  draftSchema,
  latest,
  local,
  memoryOf,
  isMemory,
  rowSchema,
  sameTopic,
  topicKey,
  type Draft,
  type Row,
} from "./records";

import { validateTask } from "./planner/domain";
import { validateHabits, repeated, isJournal } from "./daily";
const demoName = "dhavin-foundation";
type BackupRequest = {
  key: "lastBackup";
  requested: string;
  revisions: number;
};

export class Journal extends Dexie {
  revisions!: Table<Row, string>;
  recovery!: Table<BackupRequest, BackupRequest["key"]>;
  constructor(name: string) {
    super(name, { chromeTransactionDurability: "strict" });
    this.version(1).stores({ revisions: "op,&[id+rev],id" });
    // Additive migration: never regenerate a revision, identifier or index.
    this.version(2).stores({ recovery: "key" });
  }
  get demo() {
    return this.name === demoName;
  }
}
// Keep the original seeded database available only under the demo link.
export const demoStore = new Journal(demoName);
export const profile = new Journal("dhavin-profile");
export const uuid = () => crypto.randomUUID();
export const snapshotKey = (rows: Row[]) =>
  rows
    .map((r) => r.op)
    .sort()
    .join(",");
export type Write = {
  op: string;
  data: Draft;
  original: string;
  source: Row["source"];
  previous?: Row;
  confirmed?: string;
  goalApproved?: boolean;
  taskApproved?: boolean;
  recipeApproved?: boolean;
};

export class RepeatReview extends Error {
  constructor(public current: Row) {
    super("A similar entry exists for this day. Review it first.");
  }
}
export class ReportReview extends Error {
  constructor(public current: Row) {
    super("Review the existing report before adding a new one.");
  }
}
export { ReportReview as PreferenceReview };
export function write(command: Write, store = profile) {
  return store.transaction("rw", store.revisions, async () => {
    const { op, source, previous } = command;
    if (source === "Sample" && !store.demo)
      throw Error("Sample entries belong only in the demo.");
    const table = store.revisions;
    const prior = await table.get(op);
    let data = draftSchema.parse(command.data);
    if (prior) {
      const parent = previous ? await table.get(previous.op) : undefined;
      const sameParent = previous
        ? parent?.id === prior.id &&
          parent.rev + 1 === prior.rev &&
          previous.rev === parent.rev &&
          previous.id === parent.id
        : prior.rev === 1;
      if (
        !sameParent ||
        prior.source !== source ||
        prior.original !== command.original.trim() ||
        (source !== "Undo" &&
          JSON.stringify(draftSchema.parse(prior.data)) !==
            JSON.stringify(data))
      )
        throw Error("This operation ID already belongs to a different change.");
      return prior;
    }
    const stamp = new Date().toISOString();
    if (
      data.memory?.category === "Goal" &&
      source !== "Undo" &&
      command.goalApproved !== true
    )
      throw Error("Approve the goal before saving.");
    let active = true;
    if (data.kind !== "Task" && data.day > local()[0])
      throw Error("Choose today or an earlier date.");
    if (Boolean(previous) !== ["Correction", "Undo"].includes(source))
      throw Error("Invalid change.");
    if (previous) {
      const history = await table.where("id").equals(previous.id).sortBy("rev");
      const last = history.at(-1);
      if (
        !last?.active ||
        last.op !== previous.op ||
        last.rev !== previous.rev ||
        last.created !== previous.created ||
        JSON.stringify(last.data.document) !== JSON.stringify(data.document) ||
        last.data.kind !== data.kind ||
        last.data.completion !== data.completion ||
        memoryOf(last.data).category !== memoryOf(data).category ||
        last.data.topic !== data.topic
      )
        throw Error(
          "This entry has changed. Open the latest version and try again.",
        );
      if (source === "Undo") {
        active = history.length > 1;
        data = history.at(-2)?.data ?? last.data;
      }
    }
    if (data.task && active) {
      if (
        source !== "Undo" &&
        (previous || data.task.state !== "Proposed") &&
        command.taskApproved !== true
      )
        throw Error("Explicit task approval required.");
      validateTask(data, previous, latest(await table.toArray()));
    }
    if (data.recipe && source !== "Undo" && command.recipeApproved !== true)
      throw Error("Explicit recipe approval required.");
    if (
      !previous &&
      !store.demo &&
      ["Reflection", "Workout"].includes(data.kind)
    ) {
      const match = repeated(data, latest(await table.toArray()));
      if (match && command.confirmed !== match.op)
        throw new RepeatReview(match);
    }
    if (isMemory(data) && source !== "Undo") {
      const evidence = data.memory?.evidence ?? [];
      const review = !previous && topicKey(data);
      const activeRows =
        evidence.length || review ? latest(await table.toArray()) : [];
      if (evidence.length) {
        const available = new Set(
          activeRows.filter((r) => isJournal(r.data)).map((r) => r.op),
        );
        if (evidence.some((op) => !available.has(op)))
          throw Error("Evidence changed. Choose a current journal entry.");
      }
      if (review) {
        const current = activeRows.find((r) => sameTopic(r.data, data));
        if (current && current.op !== command.confirmed)
          throw new ReportReview(current);
        if (!current && command.confirmed)
          throw Error("The previous report changed. Review again.");
      }
    }
    const row = rowSchema.parse({
      id: previous?.id ?? uuid(),
      rev: (previous?.rev ?? 0) + 1,
      op,
      created: previous?.created ?? stamp,
      updated: stamp,
      source,
      original: command.original,
      data,
      active,
    });
    if (data.habit || data.completion)
      validateHabits(latest([...(await table.toArray()), row]));
    await table.add(row);
    return row;
  });
}
export async function startDemo(store = demoStore) {
  if (!store.demo) throw Error("Sample entries belong only in the demo.");
  await store.transaction("rw", store.revisions, async () => {
    if (await store.revisions.count()) return;
    const [today, now] = local();
    const examples: [Draft["kind"], string, string, number, number][] = [
      [
        "Reflection",
        "A quiet walk before the city woke up. Felt good to leave my phone behind.",
        "",
        0,
        7,
      ],
      ["Workout", "Push workout · 45 min", "", 0, 53],
      [
        "Note",
        "Look up the trail to the old lighthouse for the weekend.",
        "",
        0,
        109,
      ],
      ["Preference", "morning", "Workout time", -1, 0],
      [
        "Reflection",
        "Reading by the window helped me unwind after work.",
        "",
        -1,
        0,
      ],
    ];
    const elapsed = Number(now.slice(0, 2)) * 60 + Number(now.slice(3));
    for (const [kind, text, topic, offset, ago] of examples.reverse()) {
      const minutes = Math.max(0, elapsed - ago);
      const time = offset
        ? null
        : [Math.floor(minutes / 60), minutes % 60]
            .map((n) => String(n).padStart(2, "0"))
            .join(":");
      await write(
        {
          op: uuid(),
          original: text,
          source: "Sample",
          data: { kind, text, topic, time, day: dayOffset(today, offset) },
        },
        store,
      );
    }
  });
}
