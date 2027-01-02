import {
  passwordKey,
  prepareVault,
  seal,
  unseal,
  type Contents,
  type Session,
  type VaultRecord,
} from "./vault";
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

export type Changes = Contents & { replace?: boolean };
export class Journal extends Dexie {
  vault!: Table<VaultRecord, "live">;
  #session?: Session;
  #generation = 0;
  get unlocked() {
    return !!this.#session;
  }
  forget() {
    ++this.#generation;
    this.#session = undefined;
  }
  async unlock(password: string) {
    this.forget();
    const generation = this.#generation;
    const box = await this.vault.get("live");
    if (!box) throw Error("Vault unavailable.");
    const key = await passwordKey(password, box.salt);
    await unseal(box, key);
    const latest = await this.vault.get("live");
    if (generation !== this.#generation || latest?.epoch !== box.epoch)
      throw Error("Session changed. Unlock again.");
    this.#session = { key, epoch: box.epoch };
  }
  async lockAll() {
    const session = this.#session;
    this.forget();
    if (!session) return;
    await this.transaction("rw", this.vault, async () => {
      if ((await this.vault.get("live"))?.epoch === session.epoch)
        await this.vault.update("live", { epoch: uuid() });
    });
  }
  async verifyPassword(password: string) {
    const session = this.#session;
    const box = await this.vault.get("live");
    if (!box || !session || session.epoch !== box.epoch)
      throw Error("Unlock first.");
    await unseal(box, await passwordKey(password, box.salt));
    if (this.#session !== session) throw Error("Session locked.");
  }
  // Verify the new ciphertext first. An intervening write aborts migration.
  async protect(password: string, expected: Row[]) {
    if (this.demo) throw Error("Select the main profile.");
    const prior = this.#session;
    const before = await this.read();
    if (!before) throw Error("Unlock first.");
    const box = await prepareVault(expected, password, before.receipt);
    await this.transaction(
      "rw",
      this.vault,
      this.revisions,
      this.recovery,
      async () => {
        const existing = await this.vault.get("live");
        if (
          existing &&
          (!prior || prior !== this.#session || existing.epoch !== prior.epoch)
        )
          throw Error("Unlock first.");
        if (!existing && prior) throw Error("Vault changed.");
        const current = existing
          ? await Dexie.waitFor(unseal(existing, prior!.key))
          : {
              rows: await this.revisions.toArray(),
              receipt: await this.recovery.get("lastBackup"),
            };
        if (
          prior !== this.#session ||
          JSON.stringify(current.receipt) !== JSON.stringify(before.receipt) ||
          JSON.stringify(current.rows) !== JSON.stringify(expected)
        )
          throw Error("History changed. Review again.");
        await this.vault.put(box);
        await this.revisions.clear();
        await this.recovery.clear();
      },
    );
    this.forget();
  }
  async read() {
    const session = this.#session;
    return this.transaction(
      "r",
      this.vault,
      this.revisions,
      this.recovery,
      async () => {
        const box = await this.vault.get("live");
        if (!box) {
          if (session) throw Error("Vault unavailable.");
          return {
            protected: false,
            rows: await this.revisions.toArray(),
            receipt: await this.recovery.get("lastBackup"),
          };
        }
        if (!session || box.epoch !== session.epoch) return null;
        const content = await Dexie.waitFor(unseal(box, session.key));
        if (session !== this.#session) return null;
        return { protected: true, ...content };
      },
    );
  }
  // Shared by individual writes, batches, receipt updates and replacement.
  // Protected rows are never staged in a plaintext store.
  atomic<T>(change: (state: Changes) => T) {
    const session = this.#session;
    return this.transaction(
      "rw",
      this.vault,
      this.revisions,
      this.recovery,
      async () => {
        const box = await this.vault.get("live");
        if (box) {
          if (
            !session ||
            session !== this.#session ||
            box.epoch !== session.epoch
          )
            throw Error("Unlock your vault first.");
          const state: Changes = await Dexie.waitFor(unseal(box, session.key));
          const result = change(state);
          const next = await Dexie.waitFor(
            seal(
              { rows: state.rows, receipt: state.receipt },
              session.key,
              box.salt,
              box.epoch,
            ),
          );
          if (this.#session !== session) throw Error("Session locked.");
          await this.vault.put(next);
          return result;
        }
        if (session || this.#session) throw Error("Vault unavailable.");
        const rows = await this.revisions.toArray();
        const before = rows.length;
        const receipt = await this.recovery.get("lastBackup");
        const state: Changes = { rows, receipt };
        const result = change(state);
        if (state.replace) await this.revisions.clear();
        const additions = state.rows.slice(state.replace ? 0 : before);
        if (additions.some((row) => row.data.document?.archive))
          throw Error("Enable your vault first.");
        if (additions.length === 1) await this.revisions.add(additions[0]);
        else if (additions.length) await this.revisions.bulkAdd(additions);
        if (state.receipt !== receipt) {
          if (state.receipt) await this.recovery.put(state.receipt);
          else await this.recovery.clear();
        }
        return result;
      },
    );
  }
  revisions!: Table<Row, string>;
  recovery!: Table<BackupRequest, BackupRequest["key"]>;
  constructor(name: string) {
    super(name, { chromeTransactionDurability: "strict" });
    this.version(1).stores({ revisions: "op,&[id+rev],id" });
    // Additive migration: never regenerate a revision, identifier or index.
    this.version(2).stores({ recovery: "key" });
    this.version(3).stores({ vault: "key" });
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
  return store.atomic((state) => writeIn(command, store, state));
}
export function writeIn(command: Write, store: Journal, state: Changes) {
  const { op, source, previous } = command;
  if (source === "Sample" && !store.demo)
    throw Error("Sample entries belong only in the demo.");
  const all = state.rows;
  const prior = all.find((r) => r.op === op);
  let data = draftSchema.parse(command.data);
  if (prior) {
    const parent = previous ? all.find((r) => r.op === previous.op) : undefined;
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
        JSON.stringify(draftSchema.parse(prior.data)) !== JSON.stringify(data))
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
    const history = all
      .filter((r) => r.id === previous.id)
      .sort((a, b) => a.rev - b.rev);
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
    validateTask(data, previous, latest(all));
  }
  if (data.recipe && source !== "Undo" && command.recipeApproved !== true)
    throw Error("Explicit recipe approval required.");
  if (
    !previous &&
    !store.demo &&
    ["Reflection", "Workout"].includes(data.kind)
  ) {
    const match = repeated(data, latest(all));
    if (match && command.confirmed !== match.op) throw new RepeatReview(match);
  }
  if (isMemory(data) && source !== "Undo") {
    const evidence = data.memory?.evidence ?? [];
    const review = !previous && topicKey(data);
    const activeRows = evidence.length || review ? latest(all) : [];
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
  if (data.habit || data.completion) validateHabits(latest([...all, row]));
  all.push(row);
  return row;
}
export async function startDemo(store = demoStore) {
  if (!store.demo) throw Error("Sample entries belong only in the demo.");
  await store.atomic((state) => {
    if (state.rows.length) return;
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
      writeIn(
        {
          op: uuid(),
          original: text,
          source: "Sample",
          data: { kind, text, topic, time, day: dayOffset(today, offset) },
        },
        store,
        state,
      );
    }
  });
}
