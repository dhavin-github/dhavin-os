import { z } from "zod";
import { dayOffset, local } from "../calendar";
import type { Draft, Row } from "../records";

const day = z.iso.date().refine((value) => value >= "1900-01-01");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const taskSchema = z
  .strictObject({
    state: z.enum(["Proposed", "Open", "Done", "Rejected"]),
    block: z.enum(["Unscheduled", "Flexible", "Fixed", "Protected"]),
    duration: z.int().min(1).max(1440),
    suggestedDay: day.optional(),
    suggestedTime: time.optional(),
    proposal: z.string().trim().min(1).max(8100).optional(),
  })
  .refine(
    (task) =>
      (!task.suggestedTime || !!task.suggestedDay) &&
      (task.block === "Unscheduled" ||
        task.state === "Open" ||
        task.state === "Done"),
  );
export type Task = z.infer<typeof taskSchema>;
type WithTask = { kind: string; time: string | null; task?: Task };
export function taskShape(data: WithTask) {
  if (data.kind !== "Task") return data.task === undefined;
  return (
    !!data.task &&
    (data.task.block === "Unscheduled"
      ? data.time === null
      : time.safeParse(data.time).success) &&
    taskSchema.safeParse(data.task).success
  );
}

export function firstOfWeek(value: string) {
  return dayOffset(value, -((new Date(value + "T12:00Z").getUTCDay() + 6) % 7));
}

export function taskDraft(text: string, suggestedDay?: string): Draft {
  const title = text.trim();
  if (!title || title.length > 8000)
    throw Error("Keep each proposal between 1 and 8,000 characters.");
  return {
    kind: "Task",
    day: local()[0],
    time: null,
    topic: "",
    text: title,
    task: taskSchema.parse({
      state: "Proposed",
      block: "Unscheduled",
      duration: 30,
      ...(suggestedDay && { suggestedDay }),
      proposal: suggestedDay ? suggestedDay + " | " + title : title,
    }),
  };
}

function timedProposal(
  text: string,
  date: string,
  start: string,
  minutes: number,
) {
  const base = taskDraft(text, date);
  return {
    ...base,
    task: taskSchema.parse({
      ...base.task,
      suggestedTime: start,
      duration: minutes,
      proposal: date + " " + start + " | " + base.text,
    }),
  };
}

// Only an explicit ISO prefix carries a suggestion. Due dates and prose are not bookings.
export function brainDump(text: string): Draft[] {
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 64 || text.length > 8000)
    throw Error("Use 1–64 lines and at most 8,000 characters.");
  return lines.map((line) => {
    const parts = /^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))?\s*\|\s*(.+)$/.exec(
      line,
    );
    if (
      !parts ||
      !day.safeParse(parts[1]).success ||
      (parts[2] && !time.safeParse(parts[2]).success)
    )
      return taskDraft(line);
    return parts[2]
      ? timedProposal(parts[3], parts[1], parts[2], 30)
      : taskDraft(parts[3], parts[1]);
  });
}
export function sessions(
  title: string,
  monday: string,
  weekdays: number[],
  start: string,
  minutes: number,
): Draft[] {
  if (
    !weekdays.length ||
    weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
  )
    throw Error("Choose at least one weekday.");
  return [...new Set(weekdays)]
    .sort((a, b) => a - b)
    .map((index) =>
      timedProposal(title, dayOffset(monday, index), start, minutes),
    );
}

const key = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
function identity(data: Draft) {
  const task = data.task;
  if (!task || task.state === "Done" || task.state === "Rejected") return [];
  const date = data.time ? data.day : task.suggestedDay;
  const start = data.time ?? task.suggestedTime;
  const keys = [JSON.stringify([key(data.text), date, start])];
  if (task.proposal) keys.push("source:" + key(task.proposal));
  return keys;
}

export function uniqueProposals(candidates: Draft[], existing: Draft[]) {
  const ids = new Set(existing.flatMap(identity));
  return candidates.filter((d) => {
    const keys = identity(d);
    if (keys.some((k) => ids.has(k))) return false;
    keys.forEach((k) => ids.add(k));
    return true;
  });
}

// Use UTC as a civil-minute axis for IST calendar fields; never parse in the host zone.
// Intervals are half-open so adjacent sessions and overnight protection work identically.
const minute = (date: string, start: string) =>
  Date.parse(date + "T" + start + ":00Z") / 60000;
function interval(data: Draft) {
  if (!data.time || data.task?.state !== "Open") return;
  const start = minute(data.day, data.time);
  return { start, end: start + data.task.duration };
}
function occupied(entries: Row[], except?: string) {
  return entries
    .flatMap((row) => {
      const span = interval(row.data);
      return span && row.id !== except ? [{ ...span, row }] : [];
    })
    .sort((a, b) => a.start - b.start);
}

export function conflicts(data: Draft, entries: Row[], except?: string) {
  const span = interval(data);
  return span
    ? occupied(entries, except)
        .filter(({ start, end }) => start < span.end && end > span.start)
        .map((slot) => slot.row)
    : [];
}

// Only suggest moving the chosen flexible block, never change existing records.
// Offer the first free slot in waking hours over the next seven days, not a full agenda.
export function replacement(
  data: Draft,
  entries: Row[],
  except?: string,
  now?: { day: string; time: string },
  reserve?: Draft,
): Draft | undefined {
  const span = interval(data);
  if (!span || data.task?.block !== "Flexible") return;
  const reserved = reserve && interval(reserve);
  const blocks: { start: number; end: number }[] = occupied(entries, except);
  if (reserved) {
    blocks.push(reserved);
    blocks.sort((a, b) => a.start - b.start);
  }
  const floor = Math.max(
    span.start + 1,
    now ? minute(now.day, now.time) : span.start,
  );
  for (let i = 0; i < 7; i++) {
    const date = dayOffset(data.day, i);
    let next = Math.max(minute(date, "07:00"), Math.ceil(floor / 15) * 15);
    const limit = minute(date, "21:00");
    for (const block of blocks) {
      if (block.start >= next + data.task.duration) break;
      if (block.end > next) next = Math.ceil(block.end / 15) * 15;
    }
    if (next + data.task.duration <= limit) {
      return {
        ...data,
        day: date,
        time: new Date(next * 60000).toISOString().slice(11, 16),
      };
    }
  }
}

export function onDay(entries: Row[], date: string) {
  const start = minute(date, "00:00");
  return occupied(entries)
    .filter((span) => span.start < start + 1440 && span.end > start)
    .map((span) => span.row);
}
export function nextAction(entries: Row[], date: string, clock: string) {
  const now = minute(date, clock);
  const next = occupied(entries).find(
    (span) => span.end > now && span.start < minute(date, "00:00") + 1440,
  );
  if (next?.row.data.task?.block === "Protected") {
    if (next.start <= now) return;
  } else if (next) return next.row;
  return entries
    .filter(
      ({ data }) =>
        data.task?.state === "Open" && data.task.block === "Unscheduled",
    )
    .sort(
      (a, b) =>
        (a.data.task?.suggestedDay ?? "~").localeCompare(
          b.data.task?.suggestedDay ?? "~",
        ) || a.created.localeCompare(b.created),
    )[0];
}

export function validateTask(
  data: Draft,
  previous: Row | undefined,
  entries: Row[],
): void {
  if (data.kind !== "Task" || !taskShape(data)) throw Error("Invalid task.");
  const current =
    previous &&
    entries.find(
      (r) =>
        r.id === previous.id && r.op === previous.op && r.data.kind === "Task",
    );
  if (previous && !current)
    throw Error("This task changed. Reopen its latest version.");
  if (current && current.data.task?.proposal !== data.task?.proposal)
    throw Error("The original proposal must be preserved.");
  const others = entries.filter((r) => r.id !== previous?.id);
  if (
    !uniqueProposals(
      [data],
      others.map((r) => r.data),
    ).length
  )
    throw Error("This proposal is already in the plan or Inbox.");
  if (conflicts(data, others).length)
    throw Error("Scheduling conflict. Review the latest plan.");
}

export function validateTaskHistory(entries: Row[]): void {
  const tasks = entries
    .filter((row) => row.data.kind === "Task")
    .map((row) => row.data);
  if (
    tasks.some((data) => !taskShape(data)) ||
    uniqueProposals(tasks, []).length !== tasks.length
  )
    throw Error("Invalid or repeated tasks.");
  const blocks = occupied(entries);
  if (blocks.some((b, i) => i > 0 && blocks[i - 1].end > b.start))
    throw Error("Scheduling conflict in backup.");
}
