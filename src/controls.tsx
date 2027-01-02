import { archiveDetails } from "./archive";
import {
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  Brain,
  ChevronRight,
  Dumbbell,
  NotebookPen,
  X,
} from "lucide-react";
import {
  formatDate,
  isMemory,
  memoryOf,
  topicKey,
  type Draft,
  type Kind,
  type Row,
} from "./records";
import { details } from "./daily";
import { NutritionDetails } from "./nutrition/details";
import { Calendar, Utensils, CheckCircle } from "lucide-react";
import EntryFields, { Evidence, GoalConsent } from "./EntryFields";
import { uuid, type Write } from "./store";
export function Icon({ kind }: { kind: Kind }) {
  const Symbol = {
    Context: Brain,
    Task: Calendar,
    Food: Utensils,
    Recipe: Utensils,
    Meal: Utensils,
    Habit: CheckCircle,
    Completion: CheckCircle,
    Conversation: BookOpen,
    Note: NotebookPen,
    Workout: Dumbbell,
    Reflection: BookOpen,
    Preference: Brain,
  }[kind];
  return (
    <span className={"symbol " + kind}>
      <Symbol size={21} />
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const label = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-start]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modalTop">
        <h2 id={label}>{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function describe(d: Draft) {
  return [d.topic, d.text, details(d)].filter(Boolean).join(" · ");
}
export function when(d: Draft, today: string) {
  return d.day === today && d.time ? shortTime(d.time) : formatDate(d.day);
}
function shortTime(value: string) {
  const [hour, minute] = value.split(":");
  return (
    (Number(hour) % 12 || 12) +
    ":" +
    minute +
    (Number(hour) >= 12 ? " pm" : " am")
  );
}
export function EntryList({
  entries,
  open,
  today,
  empty,
}: {
  entries: Row[];
  open: (row: Row) => void;
  today: string;
  empty: string;
}) {
  if (!entries.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="entries">
      {entries.map((r) => (
        <li key={r.id}>
          <button className="entry" onClick={() => open(r)}>
            <Icon kind={r.data.kind} />
            <span className="info">
              <strong>{r.data.kind}</strong>
              <span className="summary">{describe(r.data)}</span>
            </span>
            <time>{when(r.data, today)}</time>
            <ChevronRight size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}
export function Details({
  row,
  rows,
  edit,
  report,
}: {
  row: Row;
  rows: Row[];
  edit: () => void;
  report: () => void;
}) {
  const d = row.data;
  const memory = isMemory(d) ? memoryOf(d) : undefined;
  const created = new Date(row.created).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
  });
  return (
    <>
      <p>
        {formatDate(d.day)} {d.time && " · " + shortTime(d.time) + " IST"}
      </p>
      <p className="content">{describe(d)}</p>
      <NutritionDetails data={d} />
      {memory && (
        <>
          <p className="fine">
            {memory.category} ·{" "}
            {memory.verification === "Confirmed"
              ? "Confirmed by you"
              : "Unverified"}
            <br />
            Created {created} IST
          </p>
          {memory.evidence.length > 0 && (
            <>
              <h3>Journal evidence</h3>
              <Evidence data={d} rows={rows} />
            </>
          )}
        </>
      )}
      <details>
        <summary>Source and revisions</summary>
        {rows
          .filter((r) => r.id === row.id)
          .sort((a, b) => b.rev - a.rev)
          .map((r) => (
            <section className="revision" key={r.op}>
              <b>
                {r.source} · v{r.rev}
              </b>{" "}
              ·{" "}
              {new Date(r.updated).toLocaleString("en-GB", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
              <p>
                {formatDate(r.data.day)} {r.data.time} · {describe(r.data)}
              </p>
              {r.data.document && (
                <p>
                  Document · {r.data.document.format} · paragraph{" "}
                  {r.data.document.part} ·{" "}
                  {r.data.document.fingerprint.slice(0, 8)} ·{" "}
                  {r.rev > 1
                    ? "Revision"
                    : r.data.document.edited
                      ? "Edited interpretation"
                      : "Source statement"}
                </p>
              )}
              {r.data.document?.archive && (
                <p className="fine content">
                  {archiveDetails(r.data.document.archive)}
                </p>
              )}
              {r.original !== r.data.text && <p>Input · {r.original}</p>}
              {memory && (
                <p className="fine">
                  {memoryOf(r.data).category} · {memoryOf(r.data).verification}
                </p>
              )}
              {r.op !== row.op && <NutritionDetails data={r.data} />}
              {r.op !== row.op && <Evidence data={r.data} rows={rows} />}
            </section>
          ))}
      </details>
      {memory && (
        <p className="fine">
          Edit to correct this report or verify it.
          {topicKey(d) &&
            " If the situation changed, add a new report to keep both."}
        </p>
      )}
      {!d.habit && !d.completion && d.kind !== "Conversation" && (
        <button className="primary wide" onClick={edit}>
          {d.task ? "Open planner" : "Edit entry"}
        </button>
      )}
      {topicKey(d) && (
        <button className="sub wide" onClick={report}>
          Add a new report
        </button>
      )}
    </>
  );
}
export function Editor({
  initial,
  previous,
  submit,
  busy,
  entries,
}: {
  initial: Draft;
  previous?: Row;
  submit: (cmd: Write) => void;
  busy: boolean;
  entries: Row[];
}) {
  const [draft, set] = useState(initial);
  const [op] = useState(uuid);
  const [goalApproved, approve] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({
          data: draft,
          previous,
          op,
          source: previous ? "Correction" : "Manual",
          original: draft.text,
          goalApproved,
        });
      }}
    >
      <EntryFields
        data={draft}
        entries={entries}
        mode={previous ? "correct" : "create"}
        change={(next) => {
          set(next);
          approve(false);
        }}
      />
      {draft.memory?.category === "Goal" && (
        <GoalConsent approved={goalApproved} change={approve} />
      )}
      <button
        disabled={
          busy ||
          !draft.text.trim() ||
          (isMemory(draft) && !draft.topic.trim()) ||
          (draft.memory?.category === "Goal" && !goalApproved) ||
          (draft.memory?.category === "Observation" &&
            !draft.memory.evidence.length)
        }
        className="primary wide"
      >
        {busy ? "Saving…" : previous ? "Save changes" : "Save entry"}
      </button>
    </form>
  );
}
