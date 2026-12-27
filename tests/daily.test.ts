import "fake-indexeddb/auto";
import { it, expect, afterEach } from "vitest";
import { latest, type Draft } from "../src/records";
import { Journal, uuid, write, RepeatReview } from "../src/store";
import { summary } from "../src/daily";
import { recipeDraft, sampleShake, shakeDraft } from "../src/nutrition/domain";
import { encrypt, decrypt, restore, validate } from "../src/backup";
const db = new Journal(uuid());
const day = "2025-01-01";
const base = { day, time: null, topic: "", text: "Train journey" };
const command = (data: Draft) => ({
  data,
  op: uuid(),
  source: "Manual" as const,
  original: data.text,
});
const save = (d: Draft) => write(command(d), db);
const rows = () => db.revisions.toArray();
afterEach(async () => {
  await db.revisions.clear();
});
it("requires retries to identify the same write", async () => {
  const c = command({ ...base, kind: "Note" });
  const first = await write(c, db);
  await expect(
    write({ ...c, data: { ...c.data, text: "different" } }, db),
  ).rejects.toThrow(/operation ID/);
  expect(await write(c, db)).toEqual(first);
  expect(await rows()).toEqual([first]);
});
it("A07: distinguishes unknown, travel and explicitly reported rest", async () => {
  expect(summary([], day)).toMatch(/not reported/);
  await save({
    ...base,
    kind: "Reflection",
    journal: { travel: true, energy: "Low", mood: "Calm" },
  });
  expect(summary(await rows(), day)).toMatch(/not reported.*Travel.*Calm.*Low/);
  await save({
    ...base,
    text: "Rest day",
    kind: "Reflection",
    journal: { rest: true },
  });
  expect(summary(await rows(), day)).toMatch(/explicitly reported/);
});
it("A05: repeated activity or reflection requires review and cannot make a second workout from a reflection", async () => {
  const workout = await save({
    ...base,
    text: "Push workout",
    kind: "Workout",
    journal: { weight: 72, minutes: 20 },
  });
  const c = command({
    ...base,
    text: "Did push, felt good",
    kind: "Reflection",
  });
  await expect(write(c, db)).rejects.toThrow(RepeatReview);
  const reflection = await write({ ...c, confirmed: workout.op }, db);
  await expect(write({ ...c, op: uuid() }, db)).rejects.toThrow(RepeatReview);
  expect(latest(await rows()).filter((r) => r.data.kind === "Workout")).toEqual(
    [workout],
  );
  expect(reflection.data.day).toBe(day);
});
it("limits pins and concurrent completions and rejects dangling references", async () => {
  const add = (text: string) =>
    save({ ...base, kind: "Habit", text, habit: { pinned: true } });
  const h = await add("Read");
  await add("Walk");
  await add("Stretch");
  await expect(add("Run")).rejects.toThrow(/three/);
  const done: Draft = {
    ...base,
    text: h.data.text,
    kind: "Completion",
    completion: h.id,
  };
  const results = await Promise.allSettled([save(done), save(done)]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await expect(
    write({ ...command(h.data), source: "Undo", previous: h }, db),
  ).rejects.toThrow(/habit/);
  const broken = (await rows()).filter((r) => r.id !== h.id);
  expect(() =>
    validate({
      format: "dhavin/4",
      rows: broken,
      exported: new Date().toISOString(),
    }),
  ).toThrow();
});
it("requires true recipe consent and restores meal snapshots, habits and journal context", async () => {
  const c = command(recipeDraft(sampleShake(), day));
  for (const recipeApproved of [false, "false" as unknown as boolean])
    await expect(write({ ...c, recipeApproved }, db)).rejects.toThrow(
      /approval/,
    );
  const original = await write({ ...c, recipeApproved: true }, db);
  await save(shakeDraft([original], day, true)!);
  const h = await save({
    ...base,
    text: "Stretch",
    kind: "Habit",
    habit: { pinned: true },
  });
  await save({
    ...base,
    kind: "Completion",
    completion: h.id,
    text: h.data.text,
  });
  await save({
    ...base,
    kind: "Reflection",
    journal: { context: "On a train", travel: true },
  });
  const before = await rows(),
    key = "synthetic test phrase";
  const copy = await decrypt(await encrypt(before, key), key);
  await db.revisions.clear();
  await restore(copy, "", db);
  expect(await rows()).toEqual(before);
  expect(before.find((r) => r.data.meal)?.data.meal?.totals.kcal).toBe(140);
});
