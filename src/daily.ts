import { z } from "zod";
import type { Draft, Row } from "./records";
export const moods = ["Low", "Calm", "Mixed", "Good", "Tired"] as const;
export const energies = ["Low", "Moderate", "High"] as const;
export const journalSchema = z.strictObject({
  mood: z.enum(moods).optional(),
  energy: z.enum(energies).optional(),
  travel: z.boolean().optional(),
  rest: z.boolean().optional(),
  context: z.string().trim().max(500).optional(),
  weight: z.number().positive().max(700).optional(),
  activity: z.enum(["Push", "Pull", "Legs", "Running", "Custom"]).optional(),
  minutes: z.int().min(1).max(1440).optional(),
});
export const habitSchema = z.strictObject({ pinned: z.boolean() });
export const isJournal = (d: { kind: string }) =>
  ["Reflection", "Note", "Workout"].includes(d.kind);
export function summary(rows: Row[], day: string) {
  const list = rows.filter((r) => r.data.day === day && isJournal(r.data));
  const workouts = list.filter((r) => r.data.kind === "Workout");
  const reflections = list.filter((r) => r.data.kind === "Reflection");
  const rest = list.some((r) => r.data.journal?.rest);
  const travel = list.some((r) => r.data.journal?.travel);
  return [
    list.length ? list.length + " journal entries" : "No journal entries",
    workouts.length
      ? workouts.length + " workouts logged"
      : !rest
        ? "Activity not reported"
        : "",
    rest ? "Inactivity explicitly reported" : "",
    travel ? "Travel reported" : "",
    ...reflections.flatMap((r) => [
      r.data.journal?.mood && "Mood: " + r.data.journal.mood,
      r.data.journal?.energy && "Energy: " + r.data.journal.energy,
    ]),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function details(d: Draft) {
  const j = d.journal;
  if (d.task)
    return [
      d.task.state,
      d.task.block,
      d.task.duration + " min",
      d.task.suggestedDay && "Suggested " + d.task.suggestedDay,
    ]
      .filter(Boolean)
      .join(" · ");
  if (d.habit) return d.habit.pinned ? "Pinned" : "Not pinned";
  if (!j) return "";
  return [
    j.activity,
    j.minutes && j.minutes + " min",
    j.weight && j.weight + " kg",
    j.mood && "Mood: " + j.mood,
    j.energy && "Energy: " + j.energy,
    j.travel && "Travel",
    j.rest && "Reported inactivity",
    j.context,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function activity(d: Draft) {
  return (
    d.journal?.activity && d.journal.activity !== "Custom"
      ? d.journal.activity
      : d.text
  )
    .toLowerCase()
    .match(/\b(push|pull|legs|run)(?:ning)?\b/)?.[1];
}
export function repeated(data: Draft, entries: Row[]) {
  if (!["Workout", "Reflection"].includes(data.kind)) return;
  const movement = activity(data);
  return entries.find(
    ({ data: d }) =>
      d.day === data.day &&
      ((d.kind === data.kind &&
        d.text.trim().toLowerCase() === data.text.trim().toLowerCase()) ||
        (movement && d.kind === "Workout" && activity(d) === movement)),
  );
}
export function validateHabits(rows: Row[]) {
  const habits = new Set<string>(),
    names = new Set<string>(),
    done = new Set<string>();
  let pins = 0;
  for (const r of rows) {
    if (!r.data.habit) continue;
    const name = r.data.text.toLowerCase();
    if (names.has(name)) throw Error("This habit already exists.");
    if (r.data.habit.pinned && ++pins > 3)
      throw Error("Unpin a habit first. Today has room for three.");
    names.add(name);
    habits.add(r.id);
  }
  for (const { data: d } of rows)
    if (d.completion) {
      const key = d.completion + ":" + d.day;
      if (!habits.has(d.completion))
        throw Error("Keep the habit while it has logged completions.");
      if (done.has(key)) throw Error("Already logged for this day.");
      done.add(key);
    }
}
