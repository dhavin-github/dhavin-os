import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import { decrypt, encrypt, readable, restore, validate } from "../src/backup";
import {
  draftSchema,
  latest,
  memoryCategories,
  memoryOf,
  type Draft,
  type Row,
} from "../src/records";
import { Journal, snapshotKey, uuid, write, type Write } from "../src/store";
import { prompts, propose, saveStarting, undoStarting } from "../src/starting";

const db = new Journal(uuid());
const rows = () => db.revisions.toArray();
const pass = "synthetic memory drill";
const note: Draft = {
  kind: "Note",
  day: "2025-02-01",
  time: null,
  topic: "",
  text: "Read by the lake",
};
function memory(
  category: (typeof memoryCategories)[number],
  evidence: string[] = [],
): Draft {
  return {
    ...note,
    kind: category === "Preference" ? "Preference" : "Context",
    topic: "Field study",
    memory: { category, verification: "Unverified", evidence },
  };
}
const command = (data: Draft): Write => ({
  data,
  original: data.text,
  source: "Manual",
  op: uuid(),
});
const correct = (previous: Row, data: Draft): Write => ({
  ...command(data),
  source: "Correction",
  previous,
});
const undo = (previous: Row) =>
  write(
    { ...command(previous.data), previous, source: "Undo", original: "Undo" },
    db,
  );

afterEach(async () => {
  await db.revisions.clear();
});

it("reviews every category and preserves edited text, provenance, dates and retry identity", async () => {
  const journal = await write(command(note), db);
  const answers = Object.fromEntries(
    prompts.map((p) => [p.label, "Example " + p.label]),
  );
  const changes = propose(answers, [journal]);
  const categories = changes.flatMap((c) =>
    c.data.memory ? [c.data.memory.category] : [],
  );
  expect(new Set(categories)).toEqual(new Set(memoryCategories));
  const observation = changes.find(
    (c) => c.data.memory?.category === "Observation",
  )!;
  observation.data.memory!.evidence = [journal.op];
  const person = changes.find((c) => c.data.memory?.category === "Person")!;
  person.data.text = "Sky · study partner";
  person.data.day = "2023-04-06";
  const goal = changes.find((c) => c.data.memory?.category === "Goal")!;
  await expect(saveStarting(changes, journal.op, db)).rejects.toThrow(/goal/);
  expect(await rows()).toEqual([journal]);
  goal.goalApproved = true;
  await saveStarting(changes, journal.op, db);
  await saveStarting(changes, journal.op, db);
  const saved = await rows();
  expect(saved).toHaveLength(changes.length + 1);
  expect(await db.revisions.get(person.op)).toMatchObject({
    original: "Example Important person",
    source: "Setup",
    data: { text: "Sky · study partner", day: "2023-04-06" },
  });
  person.data.text = "Different content";
  await expect(saveStarting(changes, journal.op, db)).rejects.toThrow();
  expect(await rows()).toEqual(saved);
  expect((await decrypt(await encrypt(saved, pass), pass)).rows).toEqual(saved);
  await undoStarting(
    changes.map((c) => c.op),
    db,
  );
  const undone = await rows();
  expect(latest(undone)).toEqual([journal]);
  expect(undone).toHaveLength(1 + changes.length * 2);
  expect(validate(JSON.parse(readable(undone))).rows).toEqual(undone);
});

it("rejects oversized reviews and rolls back the whole undo if any entry changed", async () => {
  const notes = Array.from({ length: 81 }, (_, i) => "Paragraph " + i);
  expect(() => propose({ "Background notes": notes.join("\n\n") }, [])).toThrow(
    /80 items/,
  );
  const changes = propose(
    { "Preferred name": "River", "First note for today": "Visit the lake" },
    [],
  );
  await saveStarting(changes, "", db);
  const second = (await db.revisions.get(changes[1].op))!;
  await write(
    correct(second, { ...second.data, text: "Visit the forest" }),
    db,
  );
  const before = await rows();
  await expect(
    undoStarting(
      changes.map((c) => c.op),
      db,
    ),
  ).rejects.toThrow(/changed/);
  expect(await rows()).toEqual(before);
});

it("rolls back a batch when edits create a duplicate or a topic conflict", async () => {
  const changes = propose({ "Background notes": "one\n\ntwo" }, []);
  changes[1].data.text = " one ";
  await expect(saveStarting(changes, "", db)).rejects.toThrow(/duplicate/);
  changes[1].data.text = "two";
  for (const c of changes) c.data = { ...memory("Project"), text: c.data.text };
  await expect(saveStarting(changes, "", db)).rejects.toThrow(
    /distinct topics/,
  );
  expect(await rows()).toEqual([]);
});

it("projects legacy memories without rewriting their history or backup format", async () => {
  for (const [topic, category] of [
    ["Current focus", "Priority"],
    ["Preferred name", "Fact"],
    ["Background notes", "Background"],
    ["Communication style", "Preference"],
  ]) {
    const kind = category === "Preference" ? "Preference" : "Context";
    const row = await write(command({ ...note, kind, topic }), db);
    expect(memoryOf(row.data)).toMatchObject({
      category,
      verification: "Unverified",
    });
    expect(row.data).not.toHaveProperty("memory");
  }
  const original = await rows();
  const backup = await decrypt(await encrypt(original, pass), pass);
  expect(backup.format).toBe("dhavin/1");
  expect(backup.rows).toEqual(original);
});

it("keeps typed metadata out of journal entries and prevents category spoofing", () => {
  const fact = memory("Fact");
  for (const invalid of [
    { ...note, memory: fact.memory },
    { ...fact, kind: "Preference" },
    { ...memory("Preference"), kind: "Context" },
    { ...fact, memory: { ...fact.memory, verification: "Assumed" } },
    { ...fact, memory: { ...fact.memory, category: "Unknown" } },
  ])
    expect(draftSchema.safeParse(invalid).success).toBe(false);
});

it("requires fresh conflict review, distinguishes reports from corrections and undoes verification", async () => {
  const first = await write(command(memory("Project")), db);
  const change = command({
    ...first.data,
    topic: "FIELD STUDY",
    day: "2025-02-02",
    text: "Observe water birds",
  });
  await expect(write(change, db)).rejects.toThrow();
  const next = await write({ ...change, confirmed: first.op }, db);
  expect(next.id).not.toBe(first.id);
  const edited = await write(
    correct(next, {
      ...next.data,
      text: "Observe waterbirds",
      memory: { ...next.data.memory!, verification: "Confirmed" },
    }),
    db,
  );
  expect(edited).toMatchObject({ id: next.id, rev: 2, created: next.created });
  const stale = { ...command(first.data), confirmed: next.op };
  await expect(write(stale, db)).rejects.toThrow();
  await expect(
    write(correct(edited, { ...edited.data, topic: "Other" }), db),
  ).rejects.toThrow();
  const reclassified = { ...edited.data, memory: memory("Fact").memory };
  await expect(write(correct(edited, reclassified), db)).rejects.toThrow();
  const reverted = await undo(edited);
  expect(reverted.data).toEqual(next.data);
  expect(latest(await rows())).toEqual([reverted, first]);
  expect(await rows()).toHaveLength(4);
});

it("requires explicit goal approval for creation and correction, but not undo", async () => {
  const add = command(memory("Goal"));
  await expect(write(add, db)).rejects.toThrow();
  const goal = await write({ ...add, goalApproved: true }, db);
  const edit = correct(goal, { ...goal.data, text: "Complete the survey" });
  await expect(write(edit, db)).rejects.toThrow();
  const updated = await write({ ...edit, goalApproved: true }, db);
  expect((await undo(updated)).data).toEqual(goal.data);
  expect(await rows()).toHaveLength(3);
});

it("rejects missing, duplicate, non-journal, withdrawn or superseded evidence", async () => {
  const fact = await write(command(memory("Fact")), db);
  const previous = await write(command(note), db);
  const current = await write(
    correct(previous, { ...note, text: "Walk by the lake" }),
    db,
  );
  const withdrawn = await write(command(note), db);
  const hidden = await undo(withdrawn);
  const before = await rows();
  for (const refs of [
    [],
    ["invalid"],
    [uuid()],
    [current.op, current.op],
    [fact.op],
    [withdrawn.op],
    [hidden.op],
    [previous.op],
    [current.op, uuid()],
  ]) {
    await expect(
      write(command(memory("Observation", refs)), db),
    ).rejects.toThrow();
  }
  expect(await rows()).toEqual(before);
  const supported = command(memory("Observation", [current.op]));
  const saved = await write(supported, db);
  expect(saved.data.memory?.evidence).toEqual([current.op]);
  expect(await write(supported, db)).toEqual(saved);
  expect(await db.revisions.count()).toBe(before.length + 1);
});

it("restores evidence by immutable revision even after source corrections and undo", async () => {
  const reflection = await write(command({ ...note, kind: "Reflection" }), db);
  const workout = await write(
    command({ ...note, kind: "Workout", text: "Run" }),
    db,
  );
  const refs = [reflection.op, workout.op];
  const observation = await write(command(memory("Observation", refs)), db);
  await write(
    correct(reflection, { ...reflection.data, text: "Read indoors" }),
    db,
  );
  await undo(workout);
  const history = await rows();
  const backup = await decrypt(await encrypt(history, pass), pass);
  expect(backup.format).toBe("dhavin/2");
  expect(backup.rows).toEqual(history);
  expect(JSON.parse(readable(history)).format).toBe("dhavin/2");
  expect(() => validate({ ...backup, format: "dhavin/1" })).toThrow();
  const dangling = { ...backup, rows: [observation] };
  await expect(restore(dangling, snapshotKey(history), db)).rejects.toThrow();
  expect(await rows()).toEqual(history);
  await db.revisions.clear();
  await restore(backup, "", db);
  expect(await rows()).toEqual(history);
  expect(await db.revisions.bulkGet(refs)).toEqual([reflection, workout]);
});
