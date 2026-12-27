import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import { latest, type Draft, type Row } from "../src/records";
import { Journal, uuid, write, snapshotKey, type Write } from "../src/store";
import { decrypt, encrypt, restore, validate } from "../src/backup";
import {
  brainDump,
  conflicts,
  firstOfWeek,
  nextAction,
  replacement,
  sessions,
  taskDraft,
  taskSchema,
  taskShape,
  validateTask,
  validateTaskHistory,
  type Task,
} from "../src/planner/domain";

const monday = "2026-07-06";
const db = new Journal(uuid());
const rows = () => db.revisions.toArray();
const command = (data: Draft, previous?: Row): Write => ({
  op: uuid(),
  source: previous ? "Correction" : "Manual",
  data,
  original: data.text,
  previous,
});
afterEach(async () => {
  await db.revisions.clear();
});
function scheduled(
  text: string,
  time: string,
  duration: number,
  block: Task["block"] = "Flexible",
  day = monday,
): Draft {
  return {
    kind: "Task",
    day,
    time,
    topic: "",
    text,
    task: { block, state: "Open", duration },
  };
}
function record(data: Draft): Row {
  const created = "2026-07-04T06:00:00Z";
  return {
    id: crypto.randomUUID(),
    op: crypto.randomUUID(),
    rev: 1,
    created,
    updated: created,
    active: true,
    source: "Manual",
    original: data.text,
    data,
  };
}

it("keeps weekly suggestions editable, Monday-first and strictly outside the calendar until approval", () => {
  expect(firstOfWeek("2026-07-12")).toBe(monday);
  expect(firstOfWeek("2027-01-01")).toBe("2026-12-28");
  const drafts = sessions("Course module", monday, [4, 0, 2, 2], "16:00", 45);
  expect(drafts.map((d) => d.task?.suggestedDay)).toEqual([
    monday,
    "2026-07-08",
    "2026-07-10",
  ]);
  expect(
    drafts.every(
      (d) => taskShape(d) && d.time === null && d.task?.state === "Proposed",
    ),
  ).toBe(true);
  const entries = drafts.map(record);
  expect(
    conflicts(scheduled("College lab", "16:00", 90, "Fixed"), entries),
  ).toEqual([]);
  expect(nextAction(entries, monday, "15:00")).toBeUndefined();
  const item = entries[0];
  const updated = {
    ...item.data,
    text: "Course first session",
    time: "17:00",
    day: monday,
    task: {
      ...item.data.task!,
      block: "Flexible" as const,
      state: "Open" as const,
    },
  };
  expect(() => validateTask(updated, item, entries)).not.toThrow();
  const forged = {
    ...updated,
    task: { ...updated.task!, proposal: "An unrelated note" },
  };
  expect(() =>
    validateTask(forged, { ...item, data: forged }, entries),
  ).toThrow(/preserved/);
  expect(() => validateTask(drafts[0], undefined, [record(updated)])).toThrow(
    /already/,
  );
  expect(() => validateTask(updated, item, [record(updated)])).toThrow(
    /changed/,
  );
});

it("keeps ambiguous dates and imported commands inert; rejects duplicate ideas before writes", () => {
  const ideas = brainDump(
    "Pay the bill sometime\n\nRead this weekend\n2026-07-09 14:30 | Studio",
  );
  expect(ideas[0].text).toBe("Pay the bill sometime");
  expect(ideas[1].task?.suggestedDay).toBeUndefined();
  expect(ideas[2].task).toMatchObject({
    suggestedDay: "2026-07-09",
    suggestedTime: "14:30",
  });
  expect(ideas.every((d) => d.time === null)).toBe(true);
  expect(
    brainDump("2026-02-30 12:00 | Invalid date")[0].task?.suggestedDay,
  ).toBeUndefined();
  expect(() =>
    validateTask(taskDraft(" read  THIS weekend "), undefined, [
      record(ideas[1]),
    ]),
  ).toThrow(/already/);
  expect(() => brainDump("a\n".repeat(65))).toThrow();
});

it("protects a college lab, downtime and an unrelated session when offering an alternate block", () => {
  const lab = record(scheduled("College lab", "14:00", 120, "Fixed"));
  const rest = record(scheduled("Leisure", "16:00", 60, "Protected"));
  const lesson = record(scheduled("Reading", "17:30", 60));
  const entries = [lab, rest, lesson];
  const before = structuredClone(entries);
  const push = scheduled("Push", "15:00", 60);
  expect(conflicts(push, entries)).toEqual([lab]);
  expect(() => validateTask(push, undefined, entries)).toThrow(/conflict/i);
  const alternative = replacement(push, entries);
  expect(alternative).toMatchObject({ day: monday, time: "18:30" });
  expect(() => validateTask(alternative!, undefined, entries)).not.toThrow();
  expect(entries).toEqual(before);
  expect(replacement(lab.data, entries)).toBeUndefined();
  expect(replacement(rest.data, entries)).toBeUndefined();
  expect(() => validateTaskHistory([...entries, record(push)])).toThrow(
    /conflict/i,
  );
  expect(() =>
    validateTaskHistory([...entries, record(alternative!)]),
  ).not.toThrow();
});

it("offers a separate move for only the displaced flexible session when a lab extends", () => {
  const lab = record(scheduled("Lab", "13:00", 60, "Fixed"));
  const workout = record(scheduled("Pull", "14:00", 45));
  const newLab = { ...lab.data, task: { ...lab.data.task!, duration: 120 } };
  const entries = [lab, workout];
  expect(conflicts(newLab, [lab, workout], lab.id)).toEqual([workout]);
  expect(
    replacement(workout.data, entries, workout.id, undefined, newLab),
  ).toMatchObject({ time: "15:00" });
  expect(() => validateTask(newLab, lab, [lab, workout])).toThrow(/conflict/i);
});

it("uses half-open overnight intervals and does not suggest work during protected time", () => {
  const sleep = record(
    scheduled("Sleep", "23:00", 480, "Protected", "2026-07-05"),
  );
  const morning = record(scheduled("Stretch", "07:00", 15));
  const rows = [sleep, morning];
  expect(() =>
    validateTask(scheduled("Too soon", "06:45", 20), undefined, rows),
  ).toThrow();
  expect(() => validateTaskHistory(rows)).not.toThrow();
  expect(nextAction(rows, monday, "06:15")).toBeUndefined();
  expect(nextAction(rows, monday, "07:10")).toEqual(morning);
  expect(nextAction(rows, monday, "07:15")).toBeUndefined();
  expect(
    nextAction([record(taskDraft("Unreviewed"))], monday, "09:00"),
  ).toBeUndefined();
});

it("requires exact approval for creating or changing blocks and keeps proposal retries idempotent", async () => {
  const suggestion = command(taskDraft("Collect specimens", monday));
  const pending = await write(suggestion, db);
  expect(await write(suggestion, db)).toEqual(pending);
  const block = scheduled("Collect specimens", "09:00", 45);
  const update = command(
    { ...block, task: { ...pending.data.task!, ...block.task! } },
    pending,
  );
  await expect(write(command(block), db)).rejects.toThrow(/approval/i);
  await expect(write(update, db)).rejects.toThrow(/approval/i);
  await expect(
    write({ ...update, taskApproved: "false" as unknown as boolean }, db),
  ).rejects.toThrow(/approval/i);
  expect(await rows()).toEqual([pending]);
  const approved = await write({ ...update, taskApproved: true }, db);
  expect(await write({ ...update, taskApproved: true }, db)).toEqual(approved);
  await expect(
    write({ ...update, op: uuid(), taskApproved: true }, db),
  ).rejects.toThrow(/changed/i);
  await expect(write({ ...suggestion, op: uuid() }, db)).rejects.toThrow(
    /already/,
  );
  expect(await rows()).toHaveLength(2);
});

it("serializes competing reservations and rejects undo into a newly occupied slot", async () => {
  const a = scheduled("Study", "11:00", 90);
  const contenders = [a, scheduled("Practice", "11:00", 60)];
  const results = await Promise.allSettled(
    contenders.map((data) =>
      write({ ...command(data), taskApproved: true }, db),
    ),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  const [chosen] = await rows();
  const moved = await write(
    {
      ...command({ ...chosen.data, time: "13:00" }, chosen),
      taskApproved: true,
    },
    db,
  );
  await write(
    {
      ...command(scheduled("College lab", "11:00", 90, "Fixed")),
      taskApproved: true,
    },
    db,
  );
  const before = await rows();
  await expect(
    write({ ...command(moved.data, moved), source: "Undo" }, db),
  ).rejects.toThrow(/conflict/i);
  expect(await rows()).toEqual(before);
});

it("preserves proposals and revisions through encrypted recovery and refuses conflicting histories", async () => {
  const pending = await write(command(taskDraft("Survey", monday)), db);
  const accepted = scheduled("Survey", "11:00", 90);
  const planned = await write(
    {
      ...command(
        { ...accepted, task: { ...pending.data.task!, ...accepted.task! } },
        pending,
      ),
      taskApproved: true,
    },
    db,
  );
  const all = await rows();
  const pass = "synthetic schedule review";
  const backup = await decrypt(await encrypt(all, pass), pass);
  expect(backup.format).toBe("dhavin/4");
  expect(() => validate({ ...backup, format: "dhavin/3" })).toThrow();
  const unsafe = {
    ...backup,
    rows: [...backup.rows, record(scheduled("Lab", "12:00", 60, "Fixed"))],
  };
  await expect(restore(unsafe, snapshotKey(all), db)).rejects.toThrow(
    /conflict/i,
  );
  expect(await rows()).toEqual(all);
  await db.revisions.clear();
  await restore(backup, "", db);
  expect(await rows()).toEqual(all);
  expect(latest(await rows())).toEqual([planned]);
});

it("rejects impossible task shapes and injected fields", () => {
  const draft = taskDraft("Review");
  expect(taskShape(draft)).toBe(true);
  expect(taskShape({ ...draft, time: "12:00" })).toBe(false);
  expect(
    taskShape({ ...draft, task: { ...draft.task!, block: "Fixed" } }),
  ).toBe(false);
  expect(taskShape({ ...draft, kind: "Note" })).toBe(false);
  expect(taskShape({ ...draft, task: undefined })).toBe(false);
  expect(taskShape(scheduled("Bad time", "24:30", 30))).toBe(false);
  for (const invalid of [
    { duration: 0 },
    { duration: 1441 },
    { duration: 0.5 },
    { open: "external data" },
    { suggestedDay: "2026-02-31" },
    { suggestedTime: "12:30" },
    { state: "Invalid" },
  ])
    expect(taskSchema.safeParse({ ...draft.task, ...invalid }).success).toBe(
      false,
    );
});
