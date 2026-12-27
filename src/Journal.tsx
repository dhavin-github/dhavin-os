import { useState } from "react";
import { details, energies, isJournal, moods, summary } from "./daily";
import { formatDate, local, type Draft, type Row } from "./records";
type Fields = NonNullable<Draft["journal"]>;
export function JournalFields({
  data,
  change,
}: {
  data: Draft;
  change: (d: Draft) => void;
}) {
  const j = data.journal ?? {};
  function set(field: keyof Fields, value: unknown) {
    const journal = {
      ...j,
      [field]: value === "" || value === false ? undefined : value,
    };
    change({
      ...data,
      journal: Object.values(journal).some((v) => v !== undefined)
        ? journal
        : undefined,
    });
  }
  return (
    <div className="journal">
      {data.kind === "Workout" && (
        <div className="pair">
          <label>
            Activity
            <select
              value={j.activity ?? ""}
              onChange={(e) => set("activity", e.target.value)}
            >
              <option value="">Not specified</option>
              {["Push", "Pull", "Legs", "Running", "Custom"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Duration (min)
            <input
              type="number"
              min="1"
              max="1440"
              value={j.minutes ?? ""}
              onChange={(e) =>
                set(
                  "minutes",
                  e.target.value ? Number(e.target.value) : undefined,
                )
              }
            />
          </label>
        </div>
      )}
      {data.kind === "Reflection" && (
        <>
          <div className="pair">
            {(["mood", "energy"] as const).map((k) => (
              <label key={k}>
                {k === "mood" ? "Mood" : "Energy"}
                <select
                  value={j[k] ?? ""}
                  onChange={(e) => set(k, e.target.value)}
                >
                  <option value="">Not reported</option>
                  {(k === "mood" ? moods : energies).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <label className="reviewItem">
            <input
              type="checkbox"
              checked={!!j.travel}
              onChange={(e) => set("travel", e.target.checked)}
            />
            Travelling
          </label>
          <label className="reviewItem">
            <input
              type="checkbox"
              checked={!!j.rest}
              onChange={(e) => set("rest", e.target.checked)}
            />
            I did not exercise that day
          </label>
        </>
      )}
      <label>
        Context or notes (optional)
        <input
          maxLength={500}
          value={j.context ?? ""}
          onChange={(e) => set("context", e.target.value)}
        />
      </label>
      <label>
        Body weight (kg, optional)
        <input
          type="number"
          step="0.01"
          min="0.01"
          max="700"
          value={j.weight ?? ""}
          onChange={(e) =>
            set("weight", e.target.value ? Number(e.target.value) : undefined)
          }
        />
      </label>
    </div>
  );
}
type Props = {
  entries: Row[];
  today: string;
  save: (data: Draft, previous?: Row) => Promise<void>;
};
export function DayReview({ entries, day }: { entries: Row[]; day: string }) {
  const [show, toggle] = useState(false);
  return (
    <section className="dayReview">
      <button aria-expanded={show} onClick={() => toggle(!show)}>
        Day summary · {formatDate(day)}
      </button>
      {show && (
        <>
          <p>{summary(entries, day)}</p>
          {entries
            .filter((r) => r.data.day === day && isJournal(r.data))
            .map((r) => (
              <p key={r.id}>
                <b>{r.data.kind} · </b>
                {r.data.text} {details(r.data)}
              </p>
            ))}
          <p className="fine">
            Based only on your logs. Missing activity is not inactivity.
          </p>
        </>
      )}
    </section>
  );
}
export function Habits({
  entries,
  today,
  save,
  compact = false,
}: Props & { compact?: boolean }) {
  const [name, setName] = useState("");
  const [day, pick] = useState<string>();
  const date = compact ? today : (day ?? today);
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const habits = entries.filter(
    (r) => r.data.habit && (!compact || r.data.habit.pinned),
  );
  if (compact && !habits.length) return null;
  async function record(d: Draft, r?: Row) {
    lock(true);
    warn("");
    try {
      await save(d, r);
      if (!r && d.habit) setName("");
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not save. Check your entries.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section className="habits" aria-label="Habits">
      {!compact && (
        <>
          <p>Keep a few routines close. Pin up to three to Today.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void record({
                kind: "Habit",
                text: name,
                day: today,
                time: null,
                topic: "",
                habit: { pinned: false },
              });
            }}
          >
            <label>
              Habit name
              <input
                maxLength={80}
                required
                disabled={busy}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button className="sub" disabled={busy || !name.trim()}>
              Add habit
            </button>
          </form>
          <label>
            Completion date
            <input
              type="date"
              min="1900-01-01"
              max={today}
              value={date}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
        </>
      )}
      {habits.map((r) => {
        const done = entries.some(
          (e) => e.data.completion === r.id && e.data.day === date,
        );
        return (
          <div key={r.id}>
            <button
              className="sub"
              disabled={!date || done || busy}
              onClick={() =>
                record({
                  kind: "Completion",
                  text: r.data.text,
                  completion: r.id,
                  day: date,
                  time: date === today ? local()[1] : null,
                  topic: "",
                })
              }
            >
              {done ? "✓ " : "＋ "}
              {r.data.text}
            </button>
            {!compact && (
              <button
                disabled={busy}
                onClick={() =>
                  record(
                    { ...r.data, habit: { pinned: !r.data.habit!.pinned } },
                    r,
                  )
                }
              >
                {r.data.habit?.pinned ? "Unpin" : "Pin to Today"}
              </button>
            )}
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
