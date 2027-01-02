import Voice from "./Voice";
import Assistant from "./Assistant";
import { route } from "./intents";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { VaultGate } from "./VaultGate";
import type { Contents } from "./vault";
import {
  Mic,
  MessageCircle,
  LockKeyhole,
  Lock,
  CalendarDays,
  Inbox,
  Ellipsis,
  ArrowRight,
  ArrowUp,
  Check,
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
  isMemory,
  memoryOf,
  newMemory,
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
  RepeatReview,
  ReportReview,
  type Write,
} from "./store";
import { Details, Editor, EntryList, Icon, Modal, describe } from "./controls";
import Setup, { type Resume } from "./Setup";
import { undoStarting } from "./starting";
import Memory from "./Memory";
import Recovery from "./Recovery";
import "./styles.css";
import "./daily.css";
import { Planner, TodayPlan } from "./planner";
import { Nutrition } from "./nutrition";
import { DayReview, Habits } from "./Journal";

const store =
  new URLSearchParams(window.location.search).get("demo") === "1"
    ? demoStore
    : profile;
const demo = store.demo;
type Page =
  "Today" | "History" | "Memory" | "Inbox" | "Week" | "Nutrition" | "Habits";
type View =
  | { type: "chat"; privateMode: boolean; initial: string; fromVoice?: boolean }
  | { type: "voice" | "help" | "settings" | "setup" | "more" }
  | { type: "entry"; row: Row }
  | { type: "edit"; data: Draft; previous?: Row; fromComposer?: boolean };
const nav = [
  ["Today", House],
  ["History", History],
  ["Memory", Layers],
] as const;
const tabs = demo
  ? nav
  : [...nav, ["Inbox", Inbox] as const, ["Week", CalendarDays] as const];
const commands = [
  "Did push yesterday",
  "Finished a run for 20 minutes",
  "Note: Try the lakeside trail",
  "Reflection yesterday: I slept well",
  "I prefer evening workouts",
];
function App({
  rows,
  receipt,
  lockNow,
}: {
  rows: Row[];
  receipt: Contents["receipt"];
  lockNow: () => void;
}) {
  const entries = useMemo(() => latest(rows), [rows]);
  const [nutritionEdit, setNutritionEdit] = useState<Row>();
  const [repeat, reprompt] = useState<{ current: Row; cmd: Write }>();
  const [page, go] = useState<Page>("Today");
  const [text, setText] = useState("");
  const [resume, pause] = useState<Resume>();
  const [view, setView] = useState<View>();
  const [error, warn] = useState("");
  const [unsupported, unknown] = useState(false);
  const [busy, lock] = useState(false);
  const writing = useRef(false);
  const [review, check] = useState<{ current: Row; cmd: Write }>();
  const [status, notify] = useState<{
    message: string;
    row?: Row;
    batch?: string[];
  }>();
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
    (r) =>
      r.data.day === today &&
      !["Context", "Task", "Recipe", "Food", "Habit", "Conversation"].includes(
        r.data.kind,
      ),
  );
  const context = entries.filter((r) => r.data.kind === "Context");
  const name = context.find(
    (r) => r.data.topic.toLowerCase() === "preferred name",
  )?.data.text;
  const setupButton = (
    <button className="primary" onClick={() => setView({ type: "setup" })}>
      {resume
        ? "Resume onboarding"
        : context.length
          ? "Add context"
          : "Set up memory"}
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
    if (view?.type === "setup") pause(undefined);
    setView(undefined);
    warn("");
    check(undefined);
    reprompt(undefined);
  }
  function change(p: Page) {
    setNutritionEdit(undefined);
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
    setView({
      type: "edit",
      fromComposer: true,
      data: {
        kind,
        day,
        time,
        text,
        topic: "",
        ...(kind === "Preference" && { memory: newMemory("Preference") }),
      },
    });
    warn("");
  }
  function addReport(kind: "Context" | "Preference", prior?: Draft) {
    const [day, time] = local();
    const category = prior
      ? memoryOf(prior).category
      : kind === "Preference"
        ? "Preference"
        : "Fact";
    setView({
      type: "edit",
      data: {
        kind,
        day,
        time,
        text: "",
        topic: prior?.topic ?? "",
        memory: newMemory(category),
      },
    });
    warn("");
  }
  function open(row: Row) {
    setView({ type: "entry", row });
    warn("");
  }
  async function save(data: Draft, previous?: Row) {
    if (writing.current) throw Error("A save is in progress.");
    writing.current = true;
    notify(undefined);
    try {
      const row = await write(
        {
          data,
          previous,
          op: uuid(),
          source: previous ? "Correction" : "Manual",
          original: data.text,
          taskApproved: !!data.task,
          recipeApproved: !!data.recipe,
        },
        store,
      );
      notify({
        message: (previous ? "Updated" : "Saved") + " · " + data.kind,
        row,
      });
    } finally {
      writing.current = false;
    }
  }
  const moduleProps = {
    entries,
    today,
    save,
    openPlanner: () => change("Week"),
  };
  async function submit(cmd: Write) {
    if (writing.current) return;
    writing.current = true;
    lock(true);
    notify(undefined);
    warn("");
    try {
      const row = await write(cmd, store);
      if (
        cmd.source === "Command" ||
        (view?.type === "edit" && view.fromComposer)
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
      if (e instanceof RepeatReview) {
        reprompt({ current: e.current, cmd });
        return;
      }
      reprompt(undefined);
      if (e instanceof ReportReview) {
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
  async function undoBatch(ops: string[]) {
    if (writing.current) return;
    writing.current = true;
    lock(true);
    notify(undefined);
    warn("");
    try {
      await undoStarting(ops, store);
      notify({ message: "Starting entries undone" });
    } catch {
      warn(
        "Could not undo the batch. No entries were changed. Check history and storage.",
      );
    } finally {
      writing.current = false;
      lock(false);
    }
  }
  function chat(privateMode = false, initial = "") {
    warn("");
    unknown(false);
    notify(undefined);
    setView({ type: "chat", privateMode, initial });
  }
  function capture() {
    if (!text.trim()) {
      setView({ type: "help" });
      return;
    }
    const data = interpret(text);
    if (!data) {
      if (!demo) {
        try {
          const cards = route(text, entries);
          if (cards.some((c) => c.kind !== "Unsupported")) {
            chat(false, text);
            return;
          }
        } catch {
          warn("Split this request into shorter statements.");
          return;
        }
      }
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
      [
        r.data.kind,
        describe(r.data),
        r.data.day,
        r.original,
        isMemory(r.data) ? memoryOf(r.data).category : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const title =
    view?.type === "voice"
      ? "Local dictation"
      : view?.type === "chat"
        ? view.privateMode
          ? "Private chat"
          : "Assistant"
        : view?.type === "more"
          ? "More"
          : view?.type === "setup"
            ? "Getting to know me"
            : view?.type === "entry"
              ? view.row.data.kind === "Context"
                ? "Memory"
                : view.row.data.kind
              : view?.type === "edit"
                ? (view.previous ? "Edit " : "New ") +
                  (view.data.kind === "Context"
                    ? "memory"
                    : view.data.kind.toLowerCase())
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
          <nav aria-label="Main" className={demo ? "" : "extraNav"}>
            {tabs.map(([name, Symbol]) => (
              <button
                key={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => change(name)}
              >
                <Symbol size={18} />
                {name}
              </button>
            ))}
            {!demo && (
              <button onClick={() => setView({ type: "more" })}>
                <Ellipsis size={18} />
                More
              </button>
            )}
          </nav>
          <div className="tools">
            {store.unlocked && (
              <button
                className="icon secureLock"
                aria-label="Lock vault"
                title="Lock all tabs"
                onClick={lockNow}
              >
                <Lock size={18} />
              </button>
            )}
            {!demo && page !== "Today" && (
              <button
                className="icon"
                aria-label="Assistant"
                title="Assistant"
                onClick={() => chat()}
              >
                <MessageCircle size={20} />
              </button>
            )}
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
                  autoComplete="off"
                  spellCheck={false}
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
              {!demo && (
                <div className="dailyNav">
                  <button onClick={() => chat(false, text)}>
                    <MessageCircle size={17} />
                    Assistant
                  </button>
                  <button
                    aria-label="Voice input"
                    onClick={() => {
                      warn("");
                      setView({ type: "voice" });
                    }}
                  >
                    <Mic size={17} />
                    Voice
                  </button>
                  <button onClick={() => chat(true)}>
                    <LockKeyhole size={16} />
                    Private chat
                  </button>
                </div>
              )}
              {unsupported && (
                <div className="hint" role="status">
                  That isn’t a supported command. Nothing was saved. Choose a
                  type above or{" "}
                  <button onClick={() => edit("Note")}>save as a note</button>.
                </div>
              )}
            </section>
            {!demo && (
              <>
                {!store.unlocked && (
                  <div className="vaultBar">
                    <span className="fine">Unencrypted · practice only</span>
                    <button
                      className="sub"
                      onClick={() => setView({ type: "settings" })}
                    >
                      <LockKeyhole size={16} />
                      Protect my data
                    </button>
                  </div>
                )}
                <TodayPlan {...moduleProps} />
                <Habits {...moduleProps} compact />
              </>
            )}
            {!demo && !context.length && (
              <section className="startCard">
                <div>
                  <h2>Getting to know me</h2>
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
            {page === "Week" || page === "Inbox" ? (
              <Planner {...moduleProps} section={page} key={page} />
            ) : page === "Nutrition" ? (
              <Nutrition
                {...moduleProps}
                edit={nutritionEdit}
                onEdited={() => setNutritionEdit(undefined)}
              />
            ) : page === "Habits" ? (
              <Habits {...moduleProps} />
            ) : page === "History" ? (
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
                {!demo && <DayReview entries={entries} day={day || today} />}
                <EntryList
                  entries={matching}
                  open={open}
                  today={today}
                  empty="No matching records. Try another date or search."
                />
              </>
            ) : (
              <Memory
                entries={entries}
                today={today}
                demo={demo}
                open={open}
                setup={() => setView({ type: "setup" })}
                add={() => addReport("Context")}
                addPreference={() => addReport("Preference")}
              />
            )}
          </>
        )}
        <footer>
          {demo
            ? "Demo profile · Sample entries included"
            : store.unlocked
              ? "Encrypted vault · auto-lock on"
              : "Unencrypted preview · Avoid sensitive data"}{" "}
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
        <div className="toast">
          <Check size={17} />
          <span role="status">
            {status.row ? (
              <button onClick={() => open(status.row!)}>
                {status.message}
              </button>
            ) : (
              status.message
            )}
          </span>
          {status.batch && (
            <button
              aria-label="Undo starting entries"
              disabled={busy}
              onClick={() => undoBatch(status.batch!)}
            >
              <Undo2 size={16} /> Undo
            </button>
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
          {view.type === "voice" && (
            <Voice
              onReview={(t) =>
                setView({
                  type: "chat",
                  privateMode: false,
                  initial: t,
                  fromVoice: true,
                })
              }
              onTranscript={(t) => {
                const combined = [text, t].filter(Boolean).join(" ");
                if (combined.length > 8000) {
                  warn(
                    "Shorten the transcript. The combined draft exceeds 8,000 characters.",
                  );
                  return;
                }
                setText(combined);
                unknown(false);
                close();
                requestAnimationFrame(() => input.current?.focus());
              }}
            />
          )}
          {view.type === "chat" && (
            <Assistant
              store={store}
              initial={view.initial}
              privateMode={view.privateMode}
              entries={entries}
              onUsed={view.fromVoice ? () => {} : setText}
              inspect={open}
            />
          )}
          {view.type === "more" && (
            <div className="moreActions">
              <button className="sub" onClick={() => chat()}>
                Open assistant
              </button>
              <button className="sub" onClick={() => chat(true)}>
                Private chat
              </button>
              {(["Nutrition", "Habits"] as const).map((p) => (
                <button
                  className="sub"
                  key={p}
                  onClick={() => {
                    close();
                    change(p);
                  }}
                >
                  {p}
                </button>
              ))}
              <button
                className="sub"
                onClick={() => {
                  close();
                  focus();
                }}
              >
                Capture
              </button>
            </div>
          )}
          {view.type === "help" && (
            <>
              <p>
                Use a quick button for free text, or try a command below. The
                quick parser handles one command at a time. AI is off by
                default. Use Assistant for several statements or a journal
                question.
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
                Press Enter to save or Shift + Enter for a new line. Use Voice
                for editable local dictation. Enable the vault before entering
                personal details.
              </p>
            </>
          )}
          {view.type === "setup" && !demo && (
            <Setup
              protectedProfile={store.unlocked}
              resume={resume}
              pause={(s) => {
                pause(s);
                setView(undefined);
              }}
              rows={rows}
              entries={entries}
              done={(batch) => {
                close();
                change("Memory");
                notify({ message: "Starting entries saved", batch });
              }}
            />
          )}
          {view.type === "settings" && (
            <Recovery
              receipt={receipt}
              lockNow={lockNow}
              store={store}
              rows={rows}
              done={() => {
                close();
                change("Today");
                pause(undefined);
                notify({ message: "Backup restored" });
              }}
            />
          )}
          {view.type === "entry" && (
            <Details
              row={view.row}
              rows={rows}
              report={() =>
                addReport(
                  view.row.data.kind === "Preference"
                    ? "Preference"
                    : "Context",
                  view.row.data,
                )
              }
              edit={() => {
                const d = view.row.data;
                if (d.task) {
                  close();
                  change(d.time ? "Week" : "Inbox");
                  return;
                }
                if (d.food || d.recipe || d.meal) {
                  close();
                  change("Nutrition");
                  setNutritionEdit(view.row);
                  return;
                }
                setView({
                  type: "edit",
                  data: view.row.data,
                  previous: view.row,
                });
              }}
            />
          )}
          {view.type === "edit" && (
            <Editor
              initial={view.data}
              entries={entries}
              previous={view.previous}
              submit={submit}
              busy={busy}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
      {repeat && (
        <Modal title="Similar record" close={() => reprompt(undefined)}>
          <p>
            {formatDate(repeat.current.data.day)} ·{" "}
            {describe(repeat.current.data)}
          </p>
          <p>
            {repeat.cmd.data.kind === "Reflection"
              ? "A reflection won’t add a workout. Keep it as a separate journal entry?"
              : "Is this a separate workout?"}
          </p>
          <button className="sub wide" onClick={() => reprompt(undefined)}>
            Return without saving
          </button>
          <button
            className="primary wide"
            disabled={busy}
            onClick={() =>
              submit({ ...repeat.cmd, confirmed: repeat.current.op })
            }
          >
            Save separately
          </button>
        </Modal>
      )}
      {review && (
        <Modal
          title={
            review.current.data.kind === "Preference"
              ? "Review preference"
              : "Review memory"
          }
          close={() => check(undefined)}
        >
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
            current{" "}
            {review.current.data.kind === "Preference"
              ? "preference"
              : "report"}
            .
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
  .then(() =>
    root.render(
      <VaultGate store={store}>
        {(data, lockNow) => (
          <App rows={data.rows} receipt={data.receipt} lockNow={lockNow} />
        )}
      </VaultGate>,
    ),
  )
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
