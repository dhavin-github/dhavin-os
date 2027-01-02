import { archiveSchema } from "./archive";
import { z } from "zod";

import { taskSchema, taskShape } from "./planner/domain";
import { foodSchema, recipeSchema, mealSchema } from "./nutrition/domain";
import { journalSchema, habitSchema, isJournal } from "./daily";
import { local, dayOffset } from "./calendar";
export { zone, local, dayOffset, formatDate } from "./calendar";
export const kinds = ["Note", "Workout", "Reflection", "Preference"] as const;
export const recordKinds = [
  ...kinds,
  "Context",
  "Task",
  "Food",
  "Recipe",
  "Meal",
  "Habit",
  "Completion",
  "Conversation",
] as const;
export type Kind = (typeof recordKinds)[number];
export const memoryCategories = [
  "Background",
  "Fact",
  "Episode",
  "Observation",
  "Person",
  "Priority",
  "Project",
  "Learning",
  "Career",
  "Academics",
  "Routine",
  "Goal",
  "Experience",
  "Preference",
] as const;
const memorySchema = z
  .strictObject({
    category: z.enum(memoryCategories),
    verification: z.enum(["Unverified", "Confirmed"]),
    evidence: z.array(z.uuid()).max(12),
  })
  .refine(
    ({ category, evidence }) =>
      new Set(evidence).size === evidence.length &&
      (category === "Observation"
        ? evidence.length > 0
        : evidence.length === 0),
  );
export type MemoryInfo = z.infer<typeof memorySchema>;
export function newMemory(category: MemoryInfo["category"]): MemoryInfo {
  return { category, verification: "Unverified", evidence: [] };
}

export const draftSchema = z
  .strictObject({
    kind: z.enum(recordKinds),
    text: z.string().trim().min(1).max(8000),
    topic: z.string().trim().max(80),
    memory: memorySchema.optional(),
    task: taskSchema.optional(),
    food: foodSchema.optional(),
    recipe: recipeSchema.optional(),
    meal: mealSchema.optional(),
    journal: journalSchema.optional(),
    habit: habitSchema.optional(),
    completion: z.uuid().optional(),
    document: z
      .strictObject({
        format: z.enum(["TXT", "MD", "JSON", "PDF", "DOCX"]),
        part: z.int().min(1).max(80),
        archive: archiveSchema.optional(),
        fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
        quoted: z.boolean(),
        edited: z.boolean(),
      })
      .optional(),
    day: z.iso.date(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable(),
  })
  .refine(
    (d) =>
      d.day >= "1900-01-01" &&
      taskShape(d) &&
      (d.kind === "Food") === !!d.food &&
      (d.kind === "Meal") === !!d.meal &&
      (d.kind === "Recipe") === !!d.recipe &&
      (d.kind === "Habit") === !!d.habit &&
      (d.kind === "Completion") === !!d.completion &&
      (!d.journal ||
        (isJournal(d) &&
          (d.kind === "Workout" ||
            (!d.journal.activity && !d.journal.minutes)) &&
          (d.kind === "Reflection" ||
            (!d.journal.rest &&
              !d.journal.travel &&
              !d.journal.energy &&
              !d.journal.mood)))) &&
      (!d.document?.archive || d.document.format === "JSON") &&
      (!d.document || !!d.memory) &&
      (!d.memory ||
        (d.memory.category === "Preference"
          ? d.kind === "Preference"
          : d.kind === "Context")) &&
      (d.kind === "Preference" || d.kind === "Context"
        ? !!d.topic
        : !d.topic) &&
      (d.kind !== "Context" ||
        d.topic.toLowerCase() !== "preferred name" ||
        ((!d.memory || d.memory.category === "Fact") &&
          d.text.length <= 40 &&
          !/[\r\n]/.test(d.text))),
  );
export type Draft = z.infer<typeof draftSchema>;
export const isMemory = (data: Draft) =>
  data.kind === "Context" || data.kind === "Preference";

// Old reports stay byte-for-byte intact; classify them only when reading.
export function memoryOf(data: Draft): MemoryInfo {
  if (data.memory) return data.memory;
  if (data.kind === "Preference") return newMemory("Preference");
  switch (data.topic.toLowerCase()) {
    case "preferred name":
      return newMemory("Fact");
    case "current focus":
      return newMemory("Priority");
    case "usual routine":
      return newMemory("Routine");
    default:
      return newMemory("Background");
  }
}
export function topicKey(data: Draft) {
  if (!isMemory(data)) return undefined;
  const category = memoryOf(data).category;
  const topic = data.topic.trim().toLowerCase();
  if (!topic || (category === "Background" && topic === "background notes"))
    return undefined;
  return category + ":" + topic;
}
export const rowSchema = z.strictObject({
  id: z.uuid(),
  op: z.uuid(),
  rev: z.int().positive(),
  created: z.iso.datetime(),
  updated: z.iso.datetime(),
  source: z.enum([
    "Sample",
    "Setup",
    "Manual",
    "Command",
    "Correction",
    "Undo",
  ]),
  original: z.string().trim().min(1).max(8100),
  active: z.boolean(),
  data: draftSchema,
});
export type Row = z.infer<typeof rowSchema>;
export function latest(rows: Row[]) {
  const heads = new Map<string, Row>();
  for (const r of rows)
    if (r.rev > (heads.get(r.id)?.rev ?? 0)) heads.set(r.id, r);
  return [...heads.values()]
    .filter((r) => r.active)
    .sort(
      (a, b) =>
        b.data.day.localeCompare(a.data.day) ||
        (b.data.time ?? "").localeCompare(a.data.time ?? "") ||
        b.created.localeCompare(a.created) ||
        b.id.localeCompare(a.id),
    );
}
export function sameTopic(a: Draft, b: Draft) {
  const key = topicKey(a);
  return key !== undefined && key === topicKey(b);
}
export function interpret(input: string, now = new Date()): Draft | null {
  const [day, time] = local(now);
  const clean = input.trim().replace(/[.!]$/, "");
  const workout =
    /^(?:I )?(?:did|completed|finished|logged) (?:a )?(push|pull|legs|run|running)(?: (?:workout|session))?(?: (?:for )?(\d{1,3}) (?:min|minutes?))?( yesterday| today)?$/i.exec(
      clean,
    );
  if (workout) {
    if (workout[2] && Number(workout[2]) === 0) return null;
    const type = workout[1].toLowerCase();
    const yesterday = workout[3]?.toLowerCase() === " yesterday";
    const title = type.startsWith("run")
      ? "Run"
      : type[0].toUpperCase() + type.slice(1) + " workout";
    return {
      kind: "Workout",
      topic: "",
      text: title + (workout[2] ? " · " + Number(workout[2]) + " min" : ""),
      day: yesterday ? dayOffset(day, -1) : day,
      time: yesterday ? null : time,
    };
  }
  const pref =
    /^I prefer (?:(morning|evening|afternoon) workouts|working out in the (morning|evening|afternoon))$/i.exec(
      clean,
    );
  if (pref)
    return {
      kind: "Preference",
      topic: "Workout time",
      text: (pref[1] || pref[2]).toLowerCase(),
      day,
      time,
    };
  const literal = /^(note|reflection)( yesterday)?:\s*([\s\S]+)$/i.exec(
    input.trim(),
  );
  if (literal && literal[3].trim())
    return {
      kind: literal[1].toLowerCase() === "note" ? "Note" : "Reflection",
      text: literal[3].trim(),
      topic: "",
      day: literal[2] ? dayOffset(day, -1) : day,
      time: literal[2] ? null : time,
    };
  return null;
}
