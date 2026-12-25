import "fake-indexeddb/auto";
import { it, expect, afterEach } from "vitest";
import {
  dayOffset,
  interpret,
  latest,
  local,
  type Draft,
} from "../src/records";
import {
  write,
  uuid,
  profile as db,
  demoStore,
  snapshotKey,
  startDemo,
  PreferenceReview,
} from "../src/store";
import { encrypt, decrypt, readable, validate, restore } from "../src/backup";

afterEach(async () => {
  await db.revisions.clear();
  await demoStore.revisions.clear();
});
const list = () => db.revisions.toArray();
const note: Draft = {
  kind: "Note",
  text: "First",
  topic: "",
  day: "2025-01-01",
  time: null,
};
const command = (data = note) => ({
  data,
  op: uuid(),
  original: data.text,
  source: "Manual" as const,
});

it("resolves retrospective dates at Kolkata midnight", async () => {
  const t = new Date("2025-12-31T18:30:00Z");
  expect(local(t)).toEqual(["2026-01-01", "00:00"]);
  expect(dayOffset("2024-03-01", -1)).toBe("2024-02-29");
  const entry = await write(command(interpret("I did push yesterday.", t)!));
  expect(entry.data).toMatchObject({
    day: "2025-12-31",
    time: null,
    text: "Push workout",
  });
  expect(entry.created).not.toBe(entry.data.day);
});
it.each([
  "Pay ₹10",
  "email my journal",
  "I did not run",
  "Schedule gym",
  "I did push and will run",
  "Maybe I did push yesterday",
  "Delete everything",
  "I did push tomorrow",
])("does not execute %s", (s) => expect(interpret(s)).toBeNull());
it("treats imperative text inside notes as inert", () =>
  expect(interpret("Note: pay now")?.kind).toBe("Note"));
it("seeds once and allows repeated genuine events while deduplicating retries", async () => {
  await Promise.all([startDemo(), startDemo()]);
  const op = command();
  await Promise.all([
    write(op, demoStore),
    write(op, demoStore),
    write(command(), demoStore),
  ]);
  expect(await demoStore.revisions.count()).toBe(7);
  expect(await list()).toEqual([]);
});
it("preserves preference evidence across a change, a correction and undo", async () => {
  const old = interpret("I prefer morning workouts.")!;
  const fresh = interpret("I prefer evening workouts.")!;
  const previous = await write(command({ ...old, day: "2020-01-01" }));
  const next = command(fresh);
  await expect(write(next)).rejects.toThrow(PreferenceReview);
  const current = await write({ ...next, confirmed: previous.op });
  const correction = {
    ...command({ ...fresh, text: "afternoon" }),
    source: "Correction" as const,
    previous: current,
  };
  const edited = await write(correction);
  await expect(write({ ...correction, op: uuid() })).rejects.toThrow(/changed/);
  await write({ ...command(edited.data), source: "Undo", previous: edited });
  expect(latest(await list()).map((r) => r.data.text)).toEqual([
    "evening",
    "morning",
  ]);
  expect(await list()).toHaveLength(4);
});
it("hides undone creates and rejects invalid dates", async () => {
  const previous = await write(command());
  await write({ ...command(), previous, source: "Undo" });
  expect(latest(await list())).toHaveLength(0);
  await expect(
    write(command({ ...note, day: "2025-02-30" })),
  ).rejects.toThrow();
  await expect(
    write(command({ ...note, day: "2999-01-01" })),
  ).rejects.toThrow();
});
it("authenticates, validates and restores without overwriting concurrent writes", async () => {
  const pass = "test-only-phrase";
  const row = await write(command());
  const file = await encrypt([row], pass);
  expect(file).not.toContain(row.data.text);
  await expect(decrypt(file, "wrong")).rejects.toThrow();
  await expect(decrypt(file.slice(0, -4), pass)).rejects.toThrow();
  const backup = await decrypt(file, pass);
  expect(backup.rows).toEqual([row]);
  for (const invalid of [
    [row, row],
    [{ ...row, rev: 2 }],
    [{ ...row, active: false }],
  ]) {
    expect(() => validate(JSON.parse(readable(invalid)))).toThrow();
  }
  await write(command());
  await expect(restore(backup, snapshotKey([row]))).rejects.toThrow(/changed/);
  expect(await list()).toHaveLength(2);
  await restore(backup, snapshotKey(await list()));
  expect(await list()).toEqual([row]);
});
it("rejects a preference changing topics through an edit", async () => {
  const previous = await write(
    command(interpret("I prefer morning workouts")!),
  );
  await expect(
    write({
      ...command({ ...previous.data, topic: "Meals" }),
      source: "Correction",
      previous,
    }),
  ).rejects.toThrow();
  expect(await list()).toEqual([previous]);
});
it.each(["0", "00", "000"])("rejects an explicit %s minute workout", (n) => {
  expect(interpret("Did push for " + n + " minutes")).toBeNull();
});
it("rolls back a restore when storage fails after clearing", async () => {
  const existing = await write(command());
  const incoming = { ...existing, op: uuid(), id: uuid() };
  const fail = () => {
    throw Error("Storage full");
  };
  db.revisions.hook("creating", fail);
  try {
    const backup = validate(JSON.parse(readable([incoming])));
    await expect(restore(backup, snapshotKey([existing]))).rejects.toThrow(
      "Storage full",
    );
    expect(await list()).toEqual([existing]);
  } finally {
    db.revisions.hook("creating").unsubscribe(fail);
  }
});
it("rejects a backup that substitutes an unrelated payload on undo", async () => {
  const previous = await write(command());
  const undo = await write({ ...command(), previous, source: "Undo" });
  expect(validate(JSON.parse(readable([undo, previous]))).rows).toHaveLength(2);
  expect(() =>
    validate(
      JSON.parse(
        readable([previous, { ...undo, data: { ...note, text: "Other" } }]),
      ),
    ),
  ).toThrow();
});

import { propose, saveStarting } from "../src/starting";
it("keeps pasted instructions inert, separates paragraphs and deduplicates repeat setup", async () => {
  const answers = {
    "Preferred name": "Sky",
    "Background notes":
      "Schedule reading\r\n\r\nDid push yesterday\n \nSchedule reading",
    "Usual routine": "  ",
    "Communication style": "brief",
    "First note for today": "Ideas",
  };
  const changes = propose(answers, []);
  expect(changes.map((c) => c.data.kind)).toEqual([
    "Context",
    "Preference",
    "Context",
    "Context",
    "Note",
  ]);
  await saveStarting(changes, "", db);
  await saveStarting(changes, "", db);
  const rows = await list();
  expect(rows).toHaveLength(5);
  expect(propose(answers, latest(rows))).toHaveLength(0);
  const pass = "synthetic-demo-only";
  const backup = await decrypt(await encrypt(rows, pass), pass);
  expect(backup.rows).toEqual(rows);
});
it("rejects stale setup and rolls back the whole batch on validation error", async () => {
  const changes = propose(
    { "Preferred name": "Taylor", "First note for today": "Picnic" },
    [],
  );
  await expect(saveStarting(changes, "stale", db)).rejects.toThrow(/changed/);
  changes[1].data.text = "";
  await expect(saveStarting(changes, "", db)).rejects.toThrow();
  expect(await list()).toEqual([]);
});
