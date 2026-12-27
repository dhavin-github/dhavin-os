import { useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { Modal } from "../controls";
import { dayOffset, formatDate, local, type Draft, type Row } from "../records";
import {
  brainDump,
  firstOfWeek,
  nextAction,
  onDay,
  sessions,
  uniqueProposals,
} from "./domain";
import Editor, { range, type Selection } from "./Editor";
import "./planner.css";

type Props = {
  entries: Row[];
  today: string;
  save: (data: Draft, previous?: Row) => Promise<void>;
  openPlanner: () => void;
};
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const short = (date: string) =>
  formatDate(date, { day: "numeric", month: "short" });
function Slot({
  row,
  edit,
  date,
  next = false,
}: {
  row: Row;
  edit: () => void;
  date?: string;
  next?: boolean;
}) {
  const { task, text, time, day } = row.data;
  return (
    <button className={"planSlot plan" + task!.block} onClick={edit}>
      <span>
        {next && <span className="planNext">Next action</span>}
        <strong>{text}</strong>
        <span className="planWhen">
          {time && (
            <>
              {date !== day && short(day) + " · "}
              {range(time, task!.duration)} ·{" "}
            </>
          )}
          {task!.block === "Protected" && <LockKeyhole size={14} />}{" "}
          {task!.block}
        </span>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}

export function TodayPlan({ entries, today, save, openPlanner }: Props) {
  const [editing, edit] = useState<Row>();
  const rows = onDay(entries, today);
  const next = nextAction(entries, today, local()[1]);
  if (next && !next.data.time) rows.unshift(next);
  if (!rows.length && !editing) return null;
  return (
    <section className="planToday" aria-label="Today’s plan">
      <div className="sectionHead">
        <h2>Today’s plan</h2>
        <button onClick={openPlanner}>
          Open plan <ArrowRight size={16} />
        </button>
      </div>
      <div className="planList">
        {rows.map((row) => (
          <Slot
            key={row.id}
            row={row}
            edit={() => edit(row)}
            date={today}
            next={row.id === next?.id}
          />
        ))}
      </div>
      {editing && (
        <Editor
          data={editing.data}
          row={editing}
          entries={entries}
          today={today}
          save={save}
          close={() => edit(undefined)}
        />
      )}
    </section>
  );
}

function WeeklyForm({
  monday,
  close,
  prepare,
}: {
  monday: string;
  close: () => void;
  prepare: (items: Draft[]) => void;
}) {
  const [title, setTitle] = useState("");
  const [days, choose] = useState<number[]>([]);
  const [time, setTime] = useState("");
  const [minutes, duration] = useState("30");
  return (
    <Modal title="Propose sessions" close={close}>
      <form
        className="planEditor"
        onSubmit={(e) => {
          e.preventDefault();
          prepare(sessions(title, monday, days, time, Number(minutes)));
          close();
        }}
      >
        <p>
          Week of {formatDate(monday)}. Review each session separately. Nothing
          is booked here.
        </p>
        <label>
          Session title
          <input
            data-start
            maxLength={240}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <fieldset className="planPick">
          <legend>Days</legend>
          {weekdays.map((day, i) => (
            <label key={day}>
              <input
                type="checkbox"
                aria-label={day}
                checked={days.includes(i)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...days, i]
                      : days.filter((d) => d !== i),
                  )
                }
              />
              <span>{day.slice(0, 3)}</span>
            </label>
          ))}
        </fieldset>
        <div className="pair">
          <label>
            Start time
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
          <label>
            Duration in minutes
            <input
              required
              type="number"
              min="1"
              max="1440"
              value={minutes}
              onChange={(e) => duration(e.target.value)}
            />
          </label>
        </div>
        <button
          className="primary wide"
          type="submit"
          disabled={!title.trim() || !days.length}
        >
          Review sessions
        </button>
      </form>
    </Modal>
  );
}

export function Planner({
  entries,
  today,
  save,
  section,
}: Props & { section: "Week" | "Inbox" }) {
  const inbox = section === "Inbox";
  const [monday, show] = useState(() => firstOfWeek(today));
  const [dump, input] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [editor, edit] = useState<Selection>();
  const [weekly, prompt] = useState(false);
  const [notice, notify] = useState("");
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const saving = useRef(false);
  const tasks = entries.filter((row) => row.data.task);
  const unscheduled = tasks.filter(
    ({ data }) =>
      data.task!.state === "Open" && data.task!.block === "Unscheduled",
  );
  const pending: Selection[] = [
    ...drafts.map((data) => ({ data })),
    ...tasks
      .filter(({ data }) => data.task!.state === "Proposed")
      .map((row) => ({ data: row.data, row })),
  ];
  const start =
    today >= monday && today <= dayOffset(monday, 6) ? today : monday;
  function review(items: Draft[]) {
    const additions = uniqueProposals(items, [
      ...drafts,
      ...tasks.map((r) => r.data),
    ]);
    const skipped = items.length - additions.length;
    warn("");
    if (drafts.length + additions.length > 64) {
      warn(
        "Review the open drafts before adding more. You can keep up to 64 drafts at once.",
      );
      return;
    }
    setDrafts([...drafts, ...additions]);
    if (inbox && additions.length) input("");
    notify(
      skipped
        ? skipped +
            (skipped === 1 ? " duplicate skipped." : " duplicates skipped.")
        : "",
    );
  }
  function remove(data: Draft) {
    setDrafts((list) => list.filter((d) => d !== data));
    notify("");
    warn("");
  }
  async function decide({ data, row }: Selection, reject: boolean) {
    if (saving.current) return;
    if (!row && reject) {
      remove(data);
      return;
    }
    saving.current = true;
    lock(true);
    warn("");
    try {
      await save(
        reject ? { ...data, task: { ...data.task!, state: "Rejected" } } : data,
        row,
      );
      remove(data);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not save this proposal.");
    } finally {
      lock(false);
      saving.current = false;
    }
  }
  const slot = (row: Row, date?: string) => (
    <Slot
      key={row.id}
      row={row}
      date={date}
      edit={() => edit({ row, data: row.data })}
    />
  );
  return (
    <div className="planner">
      {inbox ? (
        <form
          className="planDump"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              review(brainDump(dump));
            } catch (error) {
              warn(error instanceof Error ? error.message : "Check the text.");
            }
          }}
        >
          <label>
            Brain dump
            <textarea
              maxLength={8000}
              placeholder="One idea per line…"
              rows={3}
              value={dump}
              onChange={(e) => input(e.target.value)}
            />
          </label>
          <div className="planBar">
            <p className="fine">
              Optional: YYYY-MM-DD HH:mm | Task. Unclear dates stay unscheduled.
            </p>
            <button
              type="submit"
              disabled={busy || !dump.trim()}
              className="primary"
            >
              Review ideas
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="planBar">
            <button className="sub" onClick={() => prompt(true)}>
              Propose sessions
            </button>
            <button
              className="primary"
              onClick={() =>
                edit({
                  data: {
                    kind: "Task",
                    day: start,
                    time: null,
                    topic: "",
                    text: "",
                    task: {
                      state: "Open",
                      block: "Flexible",
                      duration: 30,
                      suggestedDay: start,
                    },
                  },
                })
              }
            >
              <Plus size={17} />
              Add block
            </button>
          </div>
          <div className="planBar planDates">
            <button
              aria-label="Previous week"
              className="icon"
              onClick={() => show(dayOffset(monday, -7))}
            >
              <ChevronLeft />
            </button>
            <button
              onClick={() => show(firstOfWeek(today))}
              title="Return to this week"
            >
              {short(monday)} – {formatDate(dayOffset(monday, 6))} · IST
            </button>
            <button
              aria-label="Next week"
              className="icon"
              onClick={() => show(dayOffset(monday, 7))}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}
      {notice && <p aria-live="polite">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {pending.length > 0 && (
        <section className="planPending">
          <h2>Proposals</h2>
          <p className="fine">
            Nothing booked. Keep drafts in Inbox to save them before leaving.
          </p>
          {pending.map((item) => {
            const { data, row } = item;
            const task = data.task!;
            return (
              <div className="planProposal" key={row?.op ?? task.proposal}>
                <strong>{data.text}</strong>
                <p className="fine">
                  {row ? "In Inbox" : "Draft"} ·{" "}
                  {task.suggestedDay
                    ? formatDate(task.suggestedDay)
                    : "No date selected"}
                  {task.suggestedTime &&
                    " · " + range(task.suggestedTime, task.duration) + " IST"}
                </p>
                <div>
                  <button
                    className="sub"
                    disabled={busy}
                    onClick={() => edit(item)}
                  >
                    Review
                  </button>
                  {!row && (
                    <button disabled={busy} onClick={() => decide(item, false)}>
                      Keep in Inbox
                    </button>
                  )}
                  <button disabled={busy} onClick={() => decide(item, true)}>
                    Reject
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      {!inbox && (
        <section className="planWeek" aria-label="Weekly calendar">
          <h2 className="planHeading">Calendar</h2>
          {weekdays.map((weekday, index) => {
            const day = dayOffset(monday, index);
            const items = onDay(tasks, day);
            return (
              <div className="planDay" key={day}>
                <h3 aria-current={day === today ? "date" : undefined}>
                  {weekday.slice(0, 3)} <time dateTime={day}>{short(day)}</time>
                </h3>
                <div>
                  {items.length ? (
                    items.map((r) => slot(r, day))
                  ) : (
                    <p className="fine">Open</p>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
      <div className="sectionHead">
        <h2>Unscheduled</h2>
      </div>
      {unscheduled.length ? (
        <div className="planList">{unscheduled.map((row) => slot(row))}</div>
      ) : (
        <p>
          {inbox
            ? "No unscheduled tasks. Add ideas above and choose what to keep."
            : "No tasks waiting for a time."}
        </p>
      )}
      {weekly && (
        <WeeklyForm
          monday={monday}
          close={() => prompt(false)}
          prepare={review}
        />
      )}
      {editor && (
        <Editor
          {...editor}
          entries={entries}
          today={today}
          save={save}
          close={(saved) => {
            if (saved) {
              remove(editor.data);
              if (saved.time) show(firstOfWeek(saved.day));
            }
            edit(undefined);
          }}
        />
      )}
    </div>
  );
}
