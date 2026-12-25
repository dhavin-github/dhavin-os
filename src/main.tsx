import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  CircleHelp,
  Feather,
  History,
  House,
  Layers,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Undo2,
  X,
} from "lucide-react";
import {
  formatDate,
  interpret,
  recordKinds,
  kinds,
  latest,
  local,
  type Draft,
  type Kind,
  type Row,
} from "./records";
import {
  demoStore,
  startDemo,
  profile,
  uuid,
  write,
  PreferenceReview,
  type Write,
} from "./store";
import { Details, Editor, EntryList, Icon, Modal, describe } from "./controls";
import Setup from "./Setup";
import Recovery from "./Recovery";
import "./styles.css";

const store =
  new URLSearchParams(window.location.search).get("demo") === "1"
    ? demoStore
    : profile;
const demo = store.demo;
type Page = "Today" | "History" | "Memory";
type View =
  | { type: "help" | "settings" | "setup" }
  | { type: "entry"; row: Row }
  | { type: "edit"; data: Draft; previous?: Row };
const nav = [
  ["Today", House],
  ["History", History],
  ["Memory", Layers],
] as const;
const commands = [
  "Did push yesterday",
  "Finished a run for 20 minutes",
  "Note: Try the lakeside trail",
  "Reflection yesterday: I slept well",
  "I prefer evening workouts",
];
function App() {
  const loaded = useLiveQuery(() => store.revisions.toArray());
  const rows = loaded ?? [];
  const entries = useMemo(() => latest(rows), [rows]);
  const [page, go] = useState<Page>("Today");
  const [text, setText] = useState("");
  const [view, setView] = useState<View>();
  const [error, warn] = useState("");
  const [unsupported, unknown] = useState(false);
  const [busy, lock] = useState(false);
  const writing = useRef(false);
  const [review, check] = useState<{ current: Row; cmd: Write }>();
  const [status, notify] = useState<{ message: string; row?: Row }>();
  const [date, refresh] = useState(() => new Date());
  const [filter, select] = useState<Kind | "All">("All");
  const [query, search] = useState("");
  const [day, pick] = useState("");
  const [offline, disconnect] = useState(!navigator.onLine);
  const input = useRef<HTMLTextAreaElement>(null);
  const [today, clock] = local(date);
  const hour = Number(clock.slice(0, 2));
  const greeting = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const todayRows = entries.filter(
    (r) => r.data.day === today && r.data.kind !== "Context",
  );
  const context = entries.filter((r) => r.data.kind === "Context");
  const name = context.find((r) => r.data.topic === "Preferred name")?.data
    .text;
  const setupButton = (
    <button className="primary" onClick={() => setView({ type: "setup" })}>
      {context.length ? "Add context" : "Set up memory"}
    </button>
  );
  const profileLink = (
    <a className="switchProfile" href={demo ? "/" : "/?demo=1"}>
      {demo ? "Return to my profile" : "Explore demo"}
    </a>
  );
  useEffect(() => {
    const sync = () => {
      refresh(new Date());
      disconnect(!navigator.onLine);
    };
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    document.addEventListener("visibilitychange", sync);
    const timer = setInterval(sync, 15000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  function close() {
    setView(undefined);
    warn("");
    check(undefined);
  }
  function change(p: Page) {
    go(p);
    select("All");
    pick("");
    search("");
    warn("");
    window.scrollTo(0, 0);
  }
  function focus() {
    change("Today");
    requestAnimationFrame(() => input.current?.focus());
  }
  function edit(kind: Kind) {
    const [day, time] = local();
    setView({ type: "edit", data: { kind, day, time, text, topic: "" } });
    warn("");
  }
  function open(row: Row) {
    setView({ type: "entry", row });
    warn("");
  }
  async function submit(cmd: Write) {
    if (writing.current) return;
    writing.current = true;
    lock(true);
    notify(undefined);
    warn("");
    try {
      const row = await write(cmd, store);
      if (
        page === "Today" &&
        (cmd.source === "Manual" || cmd.source === "Command")
      ) {
        setText("");
        unknown(false);
      }
      notify(
        cmd.source === "Undo"
          ? { message: "Change undone" }
          : {
              message:
                (cmd.previous ? "Updated" : "Saved") +
                " · " +
                (row.data.kind === "Workout"
                  ? row.data.text.slice(0, 32)
                  : row.data.kind) +
                " · " +
                formatDate(row.data.day, { day: "numeric", month: "short" }),
              row,
            },
      );
      refresh(new Date());
      close();
    } catch (e) {
      if (e instanceof PreferenceReview) {
        check({ current: e.current, cmd });
        return;
      }
      check(undefined);
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not save. Check the date, details and available storage.",
      );
    } finally {
      writing.current = false;
      lock(false);
    }
  }
  function capture() {
    if (!text.trim()) {
      setView({ type: "help" });
      return;
    }
    const data = interpret(text);
    if (!data) {
      unknown(true);
      notify(undefined);
      return;
    }
    void submit({ data, source: "Command", op: uuid(), original: text });
  }
  const matching = entries.filter(
    (r) =>
      (filter === "All" || filter === r.data.kind) &&
      (!day || r.data.day === day) &&
      [r.data.kind, describe(r.data), r.data.day, r.original]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const prefs = entries.filter((r) => r.data.kind === "Preference");
  const topics = Array.from(
    new Set(prefs.map((r) => r.data.topic.toLowerCase())),
  );
  if (!loaded)
    return (
      <main>
        <p role="status">Opening local records…</p>
      </main>
    );
  const title =
    view?.type === "setup"
      ? "Starting memory"
      : view?.type === "entry"
        ? view.row.data.kind
        : view?.type === "edit"
          ? (view.previous ? "Edit " : "New ") + view.data.kind.toLowerCase()
          : view?.type === "help"
            ? "Capture guide"
            : "Data & privacy";
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => change("Today")}>
            <img alt="" src="/mark.svg" />
            Dhavin OS
          </button>
          <nav aria-label="Main">
            {nav.map(([name, Symbol]) => (
              <button
                key={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => change(name)}
              >
                <Symbol size={18} />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="mobileHelp icon"
              aria-label="Capture guide"
              onClick={() => setView({ type: "help" })}
            >
              <CircleHelp size={20} />
            </button>
            <span>
              <ShieldCheck size={17} />
              {offline ? "Offline" : "Local only"}
            </span>
            <button
              className="icon"
              aria-label="Data and privacy settings"
              onClick={() => setView({ type: "settings" })}
            >
              <Settings size={21} />
            </button>
          </div>
        </div>
      </header>
      <main>
        {page === "Today" ? (
          <>
            <div className="vista" aria-hidden="true" />
            <div className="welcome">
              <p className="overline">
                {formatDate(today, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </p>
              <h1>
                Good {greeting}
                {name ? ", " + name : ""}.
              </h1>
            </div>
            <section className="composer" aria-label="Capture">
              <div className="typing">
                <Feather size={23} />
                <textarea
                  ref={input}
                  readOnly={busy}
                  maxLength={8000}
                  rows={2}
                  aria-label="Capture an entry"
                  placeholder="What’s on your mind?"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    unknown(false);
                    warn("");
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      capture();
                    }
                  }}
                />
              </div>
              <div className="actions">
                <div className="quick">
                  {kinds.map((kind) => (
                    <button key={kind} onClick={() => edit(kind)}>
                      <Icon kind={kind} />
                      {kind}
                    </button>
                  ))}
                </div>
                <div className="send">
                  <button
                    aria-label="Capture guide"
                    title="Supported commands"
                    className="icon"
                    onClick={() => setView({ type: "help" })}
                  >
                    <CircleHelp size={20} />
                  </button>
                  <button
                    className="primary"
                    aria-label="Save command"
                    onClick={capture}
                    disabled={busy}
                  >
                    <ArrowUp size={22} />
                  </button>
                </div>
              </div>
              {unsupported && (
                <div className="hint" role="status">
                  That isn’t a supported command. Nothing was saved. Choose a
                  type above or{" "}
                  <button onClick={() => edit("Note")}>save as a note</button>.
                </div>
              )}
            </section>
            {!demo && !context.length && (
              <section className="startCard">
                <div>
                  <h2>What should I remember?</h2>
                  <p>
                    Start with a few prompts or paste your notes. Review each
                    item before saving.
                  </p>
                </div>
                <div>
                  {setupButton}
                  {profileLink}
                </div>
              </section>
            )}
            <div className="sectionHead">
              <h2>Today’s log</h2>
              <button onClick={() => change("History")}>
                View history <ArrowRight size={17} />
              </button>
            </div>
            <EntryList
              entries={todayRows}
              today={today}
              open={open}
              empty="Nothing logged today."
            />
          </>
        ) : (
          <>
            <div className="sectionHead inner">
              <h1>{page}</h1>
              <button className="primary" onClick={focus}>
                <Plus size={18} />
                Capture
              </button>
            </div>
            {page === "History" ? (
              <>
                <div className="filters">
                  <label className="search">
                    <Search size={19} />
                    <input
                      type="search"
                      aria-label="Search entries"
                      placeholder="Search entries"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Entry type"
                    value={filter}
                    onChange={(e) => select(e.target.value as typeof filter)}
                  >
                    <option value="All">All types</option>
                    {recordKinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    aria-label="Event date"
                    value={day}
                    max={today}
                    onChange={(e) => pick(e.target.value)}
                  />
                </div>
                <EntryList
                  entries={matching}
                  open={open}
                  today={today}
                  empty="No matching records. Try another date or search."
                />
              </>
            ) : (
              <>
                {!demo && (
                  <>
                    <div className="sectionHead">
                      <h2>About you</h2>
                      {setupButton}
                    </div>
                    <EntryList
                      entries={context}
                      showTopics
                      today={today}
                      open={open}
                      empty="Add a little background or paste notes to get started."
                    />
                  </>
                )}
                <div className="sectionHead">
                  <h2>Preferences</h2>
                </div>
                <p>Choose a record to inspect its source or correct it.</p>
                <button
                  className="sub"
                  onClick={() => {
                    const [day, time] = local();
                    setView({
                      type: "edit",
                      data: {
                        day,
                        time,
                        kind: "Preference",
                        text: "",
                        topic: "",
                      },
                    });
                  }}
                >
                  <Plus size={18} />
                  Add preference
                </button>
                {topics.length === 0 && <p>No preferences saved.</p>}
                {topics.map((topic) => {
                  const group = prefs.filter(
                    (r) => r.data.topic.toLowerCase() === topic,
                  );
                  return (
                    <section className="memory" key={topic}>
                      <h2>{group[0].data.topic}</h2>
                      {group.map((r, i) => (
                        <button key={r.id} onClick={() => open(r)}>
                          <span>{i ? "Previous" : "Current"}</span>
                          <b>{r.data.text}</b>
                          <time>{formatDate(r.data.day)}</time>
                          <ChevronRight size={17} />
                        </button>
                      ))}
                    </section>
                  );
                })}
              </>
            )}
          </>
        )}
        <footer>
          {demo
            ? "Demo profile · Sample entries included"
            : "Local preview · Avoid sensitive data"}{" "}
          <span>·</span> IST
          {(demo || context.length > 0 || page !== "Today") && (
            <div>{profileLink}</div>
          )}
        </footer>
        {!view && error && <p role="alert">{error}</p>}
      </main>
      {busy && !view && (
        <div className="toast" role="status">
          Saving…
        </div>
      )}
      {status && !view && !review && (
        <div className="toast" role="status">
          <Check size={17} />
          {status.row ? (
            <button onClick={() => open(status.row!)}>{status.message}</button>
          ) : (
            status.message
          )}
          {status.row && (
            <button
              disabled={busy}
              onClick={() =>
                submit({
                  source: "Undo",
                  original: "Undo",
                  previous: status.row,
                  data: status.row!.data,
                  op: uuid(),
                })
              }
            >
              <Undo2 size={16} />
              Undo
            </button>
          )}
          <button
            className="icon"
            aria-label="Dismiss"
            onClick={() => notify(undefined)}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {view && (
        <Modal title={title} close={close}>
          {view.type === "help" && (
            <>
              <p>
                Use a quick button for free text, or try a command below. The
                parser handles one command at a time. AI is off.
              </p>
              <div className="examples">
                {commands.map((item) => (
                  <button
                    key={item}
                    onClick={() => {
                      setText(item);
                      close();
                      focus();
                      unknown(false);
                    }}
                  >
                    {item}
                    <ArrowUp size={17} />
                  </button>
                ))}
              </div>
              <p>
                Press Enter to save or Shift + Enter for a new line. Use your
                keyboard’s dictation button for voice input. Avoid sensitive
                details in this preview.
              </p>
            </>
          )}
          {view.type === "setup" && !demo && (
            <Setup
              rows={rows}
              entries={entries}
              done={() => {
                close();
                change("Memory");
                notify({ message: "Starting entries saved" });
              }}
            />
          )}
          {view.type === "settings" && (
            <Recovery
              store={store}
              rows={rows}
              done={() => {
                close();
                change("Today");
                notify({ message: "Backup restored" });
              }}
            />
          )}
          {view.type === "entry" && (
            <Details
              row={view.row}
              rows={rows}
              edit={() =>
                setView({
                  type: "edit",
                  data: view.row.data,
                  previous: view.row,
                })
              }
            />
          )}
          {view.type === "edit" && (
            <Editor
              initial={view.data}
              previous={view.previous}
              submit={submit}
              busy={busy}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
      {review && (
        <Modal title="Review preference" close={() => check(undefined)}>
          <p>{review.current.data.topic}</p>
          <p>
            Current · {review.current.data.text} (
            {formatDate(review.current.data.day)})
          </p>
          <p>
            New report · {review.cmd.data.text} (
            {formatDate(review.cmd.data.day)})
          </p>
          <p>
            Both reports will be kept. The most recent event determines the
            current preference.
          </p>
          <button
            className="primary wide"
            disabled={busy}
            onClick={() =>
              submit({ ...review.cmd, confirmed: review.current.op })
            }
          >
            Save both reports
          </button>
        </Modal>
      )}
    </>
  );
}

const root = createRoot(document.getElementById("root")!);
(demo ? startDemo() : profile.open())
  .then(() => root.render(<App />))
  .catch(() =>
    root.render(
      <main>
        <h1>Storage unavailable</h1>
        <p>
          Open a secure local origin with browser storage enabled. Existing data
          has not been cleared.
        </p>
      </main>,
    ),
  );
