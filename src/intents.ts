import { z } from "zod";
import {
  dayOffset,
  local,
  formatDate,
  interpret,
  isMemory,
  memoryOf,
  topicKey,
  latest,
  draftSchema,
  type Row,
} from "./records";
import { type Journal, writeIn } from "./store";
import { repeated, summary, details, isJournal, activity } from "./daily";
import { shakeDraft, dayTotals } from "./nutrition/domain";
import { taskDraft } from "./planner/domain";
import { checkedSpans, type LocalProvider } from "./provider";

export const example =
  "Had my usual shake with an extra banana, finished a push workout, felt tired today and need to finish the second Fanout module by Saturday.";
const cardSchema = z.strictObject({
  kind: z.enum([
    "Note",
    "Meal",
    "Workout",
    "Reflection",
    "Task",
    "Memory",
    "History",
    "Unsupported",
  ]),
  source: z.string().trim().min(1).max(8000),
  message: z.string(),
  data: draftSchema.optional(),
  duplicate: z.uuid().optional(),
});
export type Card = z.infer<typeof cardSchema>;
type Label = Card["kind"];
function answer(
  source: string,
  entries: Row[],
  today: string,
): Card | undefined {
  const q = source.replace(/[?.!]$/, "").trim();
  const yesterday = dayOffset(today, -1);
  const result = (kind: "Memory" | "History", message: string): Card => ({
    source,
    kind,
    message,
  });
  const match =
    /^(?:what do you (?:know|remember) about|remembered|find memory:?|what is my|what's my)\s+(.+)$/i.exec(
      q,
    );
  if (match || /^what do (?:I prefer|you remember)$/i.test(q)) {
    const term = match?.[1].toLowerCase().replace(/^my /, "") ?? "";
    const preference = /^what do I prefer$/i.test(q);
    const prior = new Set<string>();
    const hits: string[] = [];
    for (const { data: d, rev } of entries) {
      if (!isMemory(d) || (preference && d.kind !== "Preference")) continue;
      const memory = memoryOf(d),
        key = topicKey(d);
      const status =
        key && prior.has(key) ? "Earlier report" : "Current report";
      if (key) prior.add(key);
      if (
        ![d.topic, d.text, memory.category].some((s) =>
          s.toLowerCase().includes(term),
        )
      )
        continue;
      hits.push(
        [
          d.topic,
          d.text,
          d.document?.archive
            ? [
                d.document.archive.status,
                d.document.archive.date_context,
                d.document.archive.sensitivity,
              ]
                .filter(Boolean)
                .join(" · ")
            : status,
          memory.verification,
          d.day + " v" + rev,
        ].join(" · "),
      );
    }
    const visible = hits.slice(0, 6);
    if (hits.length > 6)
      visible.push(
        "Showing 6 of " + hits.length + " matches. See Memory for all reports.",
      );
    return result(
      "Memory",
      visible.join("\n") || "No matching memory recorded.",
    );
  }
  const last = /^when did I last (run|work out|do (?:push|pull|legs))$/i.exec(
    q,
  );
  if (last) {
    const key = last[1].toLowerCase().replace("do ", "");
    const row = entries.find(
      ({ data: d }) =>
        d.kind === "Workout" && (key === "work out" || activity(d) === key),
    );
    return result(
      "History",
      row
        ? row.data.day + " · " + row.data.text + " · v" + row.rev
        : "No matching workout recorded.",
    );
  }
  const date =
    /^(what did I (?:do|log|eat)|show(?: my)? (?:journal|workouts|day)|summarize|how many calories(?: did I eat)?) (?:on )?(today|yesterday|\d{4}-\d\d-\d\d)$/i.exec(
      q,
    );
  if (!date) return;
  const token = date[2].toLowerCase();
  const day =
    token === "yesterday" ? yesterday : token === "today" ? today : token;
  if (!z.iso.date().safeParse(day).success || day > today)
    return result(
      "History",
      "Requires clarification · choose a valid past day or today.",
    );
  const rows = entries.filter((r) => r.data.day === day);
  const meals = rows.flatMap((r) => (r.data.meal ? [r.data.meal] : []));
  if (/calories/i.test(q)) {
    const kcal = dayTotals(meals)?.kcal;
    return result(
      "History",
      day +
        " · " +
        (!meals.length
          ? "No meals logged."
          : kcal == null
            ? "Energy unknown."
            : kcal + " kcal from logged meals."),
    );
  }
  const selected = rows.filter(({ data: d }) =>
    /eat/i.test(q)
      ? !!d.meal
      : /workouts/i.test(q)
        ? d.kind === "Workout"
        : isJournal(d) || d.meal || d.completion,
  );
  return result(
    "History",
    [
      formatDate(day),
      ...(/eat|workouts/i.test(q) ? [] : [summary(rows, day)]),
      ...selected
        .slice(0, 8)
        .map((r) =>
          [r.data.text, details(r.data), "v" + r.rev]
            .filter(Boolean)
            .join(" · "),
        ),
      ...(!selected.length
        ? ["No matching records."]
        : selected.length > 8
          ? [
              "Showing 8 of " +
                selected.length +
                " matches. See History for all entries.",
            ]
          : []),
    ].join("\n"),
  );
}
function classify(raw: string, entries: Row[], today: string): Card {
  const source = raw.trim();
  const q = source.replace(/[.!]$/, "");
  const result = answer(source, entries, today);
  if (result) return result;
  const unsupported: Card = {
    kind: "Unsupported",
    source,
    message: "Unsupported · nothing will be changed.",
  };
  const day = /\byesterday$/i.test(q) ? dayOffset(today, -1) : today;
  let data = interpret(source);
  if (data?.kind === "Preference")
    return {
      kind: "Memory",
      source,
      message:
        "Requires confirmation · use the Preference button to review both reports.",
    };
  if (!data) {
    if (
      /^(?:I )?had my usual shake(?: with an extra banana)?(?: yesterday| today)?$/i.test(
        q,
      )
    ) {
      data = shakeDraft(entries, day, /extra banana/i.test(q)) ?? null;
      if (!data)
        return {
          kind: "Meal",
          source,
          message:
            "Requires clarification · select a single saved Usual shake and a measured banana in Nutrition.",
        };
    } else if (
      /^(?:I )?(?:felt|feel) (?:tired|good|calm|low|mixed)(?: yesterday| today)?$/i.test(
        q,
      )
    ) {
      data = {
        kind: "Reflection",
        text: q,
        day,
        time: null,
        topic: "",
        journal: {
          mood: /tired/i.test(q)
            ? "Tired"
            : /calm/i.test(q)
              ? "Calm"
              : /good/i.test(q)
                ? "Good"
                : /low/i.test(q)
                  ? "Low"
                  : "Mixed",
        },
      };
    } else if (
      /^(?:I )?(?:was travelling|was traveling|travelled|traveled|did not exercise|didn't exercise)(?: yesterday| today)?$/i.test(
        q,
      )
    ) {
      data = {
        kind: "Reflection",
        text: q,
        day,
        time: null,
        topic: "",
        journal: /travel/i.test(q) ? { travel: true } : { rest: true },
      };
    } else {
      const task = /^(?:(?:I )?need to |task:\s*|remind me to )(.+)$/i.exec(q);
      if (
        !task ||
        /\b(pay|purchase|send|email|delete|transfer|wire|buy|reschedule|schedule)\b/i.test(
          task[1],
        )
      )
        return unsupported;
      data = taskDraft(task[1]);
    }
  }
  const kind = data.kind as Label;
  const duplicate = repeated(data, entries)?.op;
  const message = duplicate
    ? "Requires confirmation · similar record already logged."
    : kind === "Task"
      ? "Proposed · Inbox only, no booking."
      : kind === "Meal"
        ? "Awaiting confirmation · only this serving."
        : "Awaiting confirmation";
  return { kind, source, message, data, duplicate };
}
export function route(
  text: string,
  entries: Row[],
  labels?: Awaited<ReturnType<LocalProvider["extract"]>>,
): Card[] {
  const input = text.trim();
  if (!input || input.length > 8000) throw Error("Use 1 to 8,000 characters.");
  const spans = labels ? checkedSpans(input, { parts: labels }) : undefined;
  const parts = /^(?:Note|Reflection)(?: yesterday)?:/i.test(input)
    ? [input]
    : input.split(
        /(?:,\s*(?:and\s+)?|[;\n]+|\s+and\s+|\s+then\s+)(?=(?:I )?(?:had |finished |did |completed |logged |felt |feel |need to |task:|reflection:|note:|remind me |was travell?ing|pay |send |delete |email ))/i,
      );
  if (parts.length > 8) throw Error("Review up to eight statements at once.");
  // A model may disagree, never redefine an action boundary or drop a question mark.
  const canonical = (s: string) => s.trim().replace(/[.!]$/, "");
  if (
    spans &&
    (parts.length !== spans.length ||
      parts.some((part, i) => canonical(part) !== canonical(spans[i].text)))
  )
    return [
      {
        kind: "Unsupported",
        source: input,
        message:
          "Requires clarification · the local model split the message differently. Use manual review.",
      },
    ];
  const today = local()[0];
  return parts.map((part, i) => {
    const card = classify(part, entries, today);
    if (spans && spans[i].kind !== card.kind)
      return cardSchema.parse({
        kind: "Unsupported",
        source: part,
        message:
          "Requires clarification · the local label and supported rules disagree.",
      });
    return cardSchema.parse(card);
  });
}
// No authority to schedule, alter recipes or goals, or write private chat.
// Rebuild the proposal inside the transaction against the newest source records.
export async function approveCard(
  raw: Card,
  op: string,
  store: Journal,
  privateMode: boolean,
) {
  if (privateMode !== false || store.demo)
    throw Error("Read-only conversation.");
  const card = cardSchema.parse(raw);
  if (
    !card.data ||
    !["Meal", "Workout", "Note", "Reflection", "Task"].includes(card.kind) ||
    card.data.kind !== card.kind
  )
    throw Error("Unsupported action.");
  return store.atomic((state) => {
    const rows = state.rows;
    const fresh = classify(card.source, latest(rows), local()[0]);
    const retry = rows.find((r) => r.op === op);
    if (!fresh.data || fresh.kind !== card.kind)
      throw Error("Review this statement again.");
    const current = draftSchema.parse(fresh.data);
    // A clock tick alone does not change an already reviewed event time.
    if (current.time !== null) current.time = card.data!.time;
    if (
      JSON.stringify(current) !== JSON.stringify(card.data) ||
      (!retry && fresh.duplicate !== card.duplicate)
    )
      throw Error("Records changed. Review this statement again.");
    return writeIn(
      {
        op,
        data: current,
        source: "Command",
        original: card.source,
        confirmed: card.duplicate,
      },
      store,
      state,
    );
  });
}
