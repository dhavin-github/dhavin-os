import {
  useLayoutEffect,
  useId,
  useEffect,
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
import { formatDate, local, type Draft, type Kind, type Row } from "./records";
import { uuid, type Write } from "./store";
export function Icon({ kind }: { kind: Kind }) {
  const Symbol = {
    Context: Brain,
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
  return d.topic ? d.topic + " · " + d.text : d.text;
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
  showTopics = false,
}: {
  showTopics?: boolean;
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
              <strong>{showTopics ? r.data.topic : r.data.kind}</strong>
              <span className="summary">
                {showTopics ? r.data.text : describe(r.data)}
              </span>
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
}: {
  row: Row;
  rows: Row[];
  edit: () => void;
}) {
  const d = row.data;
  return (
    <>
      <p>
        {formatDate(d.day)} {d.time && " · " + shortTime(d.time) + " IST"}
      </p>
      <p className="content">{describe(d)}</p>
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
              {r.original !== r.data.text && <p>Input · {r.original}</p>}
            </section>
          ))}
      </details>
      <button className="primary wide" onClick={edit}>
        Edit entry
      </button>
    </>
  );
}
export function Editor({
  initial,
  previous,
  submit,
  busy,
}: {
  initial: Draft;
  previous?: Row;
  submit: (cmd: Write) => void;
  busy: boolean;
}) {
  const [draft, set] = useState(initial);
  const [op] = useState(uuid);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    area.current?.focus();
  }, []);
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
        });
      }}
    >
      {draft.kind === "Preference" && (
        <label>
          Topic
          <input
            readOnly={!!previous}
            required
            maxLength={80}
            value={draft.topic}
            placeholder="Workout time"
            onChange={(e) => set({ ...draft, topic: e.target.value })}
          />
        </label>
      )}
      <label>
        {draft.kind === "Preference" ? "Preference" : "Details"}
        <textarea
          ref={area}
          data-start
          rows={4}
          required
          maxLength={
            draft.kind === "Context" && draft.topic === "Preferred name"
              ? 40
              : 8000
          }
          placeholder={
            draft.kind === "Workout"
              ? "Activity, duration and any notes"
              : "Write here…"
          }
          value={draft.text}
          onChange={(e) => set({ ...draft, text: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Date
          <input
            type="date"
            min="1900-01-01"
            max={local()[0]}
            required
            value={draft.day}
            onChange={(e) => set({ ...draft, day: e.target.value, time: null })}
          />
        </label>
        <label>
          Time (IST, optional)
          <input
            type="time"
            value={draft.time ?? ""}
            onChange={(e) => set({ ...draft, time: e.target.value || null })}
          />
        </label>
      </div>
      <button
        disabled={
          busy ||
          !draft.text.trim() ||
          (draft.kind === "Preference" && !draft.topic.trim())
        }
        className="primary wide"
      >
        {busy ? "Saving…" : previous ? "Save changes" : "Save entry"}
      </button>
    </form>
  );
}
