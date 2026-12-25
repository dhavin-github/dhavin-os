import { useMemo, useState } from "react";
import {
  Binoculars,
  Bookmark,
  BookOpen,
  Brain,
  Briefcase,
  CalendarDays,
  ChevronRight,
  Compass,
  Flag,
  Folder,
  GraduationCap,
  Heart,
  Plus,
  Repeat,
  Search,
  Sunrise,
  UserRound,
} from "lucide-react";
import {
  formatDate,
  memoryCategories,
  memoryOf,
  topicKey,
  type Row,
} from "./records";
import "./memory.css";

const icons = {
  Background: Brain,
  Fact: Bookmark,
  Episode: CalendarDays,
  Observation: Binoculars,
  Person: UserRound,
  Priority: Compass,
  Project: Folder,
  Learning: BookOpen,
  Career: Briefcase,
  Academics: GraduationCap,
  Routine: Repeat,
  Goal: Flag,
  Experience: Sunrise,
  Preference: Heart,
};

type Props = {
  entries: Row[];
  today: string;
  demo: boolean;
  open: (row: Row) => void;
  setup: () => void;
  add: () => void;
  addPreference: () => void;
};

// Determine report order before filtering. A search for an older value must
// never promote that report to "Current" when the newest one doesn't match.
function groupReports(entries: Row[], demo: boolean) {
  const groups = new Map<string, Row[]>();
  for (const row of entries) {
    if (row.data.kind !== "Preference" && (demo || row.data.kind !== "Context"))
      continue;
    const key = topicKey(row.data) ?? row.id;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()];
}

export default function Memory({
  entries,
  today,
  demo,
  open,
  setup,
  add,
  addPreference,
}: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [verification, setVerification] = useState("");
  const groups = useMemo(() => groupReports(entries, demo), [entries, demo]);
  const activeOps = useMemo(
    () => new Set(entries.map((row) => row.op)),
    [entries],
  );
  const preferenceButton = (
    <button className="sub" onClick={addPreference}>
      <Plus size={17} /> Add preference
    </button>
  );

  if (demo)
    return (
      <>
        <div className="sectionHead">
          <h2>Preferences</h2>
        </div>
        <p>Choose a record to inspect its source or correct it.</p>
        {preferenceButton}
        {!groups.length && <p>No preferences saved.</p>}
        {groups.map((group) => (
          <section className="memory" key={group[0].id}>
            <h2>{group[0].data.topic}</h2>
            {group.map((row, i) => (
              <button key={row.id} onClick={() => open(row)}>
                <span>{i ? "Previous" : "Current"}</span>
                <b>{row.data.text}</b>
                <time dateTime={row.data.day}>{formatDate(row.data.day)}</time>
                <ChevronRight size={17} />
              </button>
            ))}
          </section>
        ))}
      </>
    );

  const hasContext = entries.some((row) => row.data.kind === "Context");
  const needle = query.trim().toLowerCase();
  const results = groups.flatMap((group) =>
    group.flatMap((row, index) => {
      const memory = memoryOf(row.data);
      const { topic, text, day, kind } = row.data;
      if (
        (category && memory.category !== category) ||
        (verification && memory.verification !== verification) ||
        (needle &&
          ![topic, text, day, memory.category, row.original].some((part) =>
            part.toLowerCase().includes(needle),
          ))
      )
        return [];
      const report =
        group.length > 1 || kind === "Preference"
          ? index
            ? "Previous"
            : "Current"
          : "";
      const Symbol = icons[memory.category];
      return (
        <li key={row.id}>
          <button className="entry" onClick={() => open(row)}>
            <span className={"symbol " + kind}>
              <Symbol size={21} />
            </span>
            <span className="info">
              <strong>{topic}</strong>
              <span className="summary">{text}</span>
              <span className="memoryMeta">
                {memory.category} · {memory.verification}
                {report && " · " + report}
                {memory.evidence.length > 0 &&
                  (memory.evidence.some((op) => !activeOps.has(op))
                    ? " · Evidence changed"
                    : " · Evidence linked")}
              </span>
            </span>
            <time dateTime={day}>
              {day === today ? "Today" : formatDate(day)}
            </time>
            <ChevronRight size={18} />
          </button>
        </li>
      );
    }),
  );
  return (
    <>
      <div className="memoryActions">
        <button className="sub" onClick={add}>
          <Plus size={17} /> Add memory
        </button>
        {preferenceButton}
        {hasContext && (
          <button className="sub" onClick={setup}>
            Add context
          </button>
        )}
      </div>
      {!hasContext && (
        <section className="startCard">
          <div>
            <h2>Start with a little background</h2>
            <p>
              Answer a few questions or paste your notes. Choose what to keep.
            </p>
          </div>
          <div>
            <button className="primary" onClick={setup}>
              Set up memory
            </button>
          </div>
        </section>
      )}
      {groups.length > 0 && (
        <>
          <div className="filters memoryFilters">
            <label>
              <Search size={19} />
              <input
                type="search"
                aria-label="Search memories"
                placeholder="Search memories"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <select
              aria-label="Memory category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {memoryCategories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              aria-label="Verification status"
              value={verification}
              onChange={(event) => setVerification(event.target.value)}
            >
              <option value="">All statuses</option>
              <option>Confirmed</option>
              <option>Unverified</option>
            </select>
          </div>
          {results.length ? (
            <ul className="entries memoryEntries" aria-label="Saved memories">
              {results}
            </ul>
          ) : (
            <div className="empty">
              <p>No matching memories.</p>
              <button
                className="sub"
                onClick={() => {
                  setCategory("");
                  setVerification("");
                  setQuery("");
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
