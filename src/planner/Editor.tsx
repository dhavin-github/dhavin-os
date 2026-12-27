import { useRef, useState } from "react";
import { Modal } from "../controls";
import {
  draftSchema,
  formatDate,
  local,
  type Draft,
  type Row,
} from "../records";
import { conflicts, replacement, type Task } from "./domain";

export function range(start: string, minutes: number) {
  const [h, m] = start.split(":").map(Number);
  const end = h * 60 + m + minutes;
  const finish = [Math.floor(end / 60) % 24, end % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return start + "–" + finish + (end >= 1440 ? " (+1 day)" : "");
}

export type Selection = { data: Draft; row?: Row };
type Props = Selection & {
  entries: Row[];
  today: string;
  save: (data: Draft, previous?: Row) => Promise<void>;
  close: (saved?: Draft) => void;
};

export default function Editor({
  data,
  row,
  entries,
  today,
  save,
  close,
}: Props) {
  const task = data.task!;
  const [text, title] = useState(data.text);
  const [block, setBlock] = useState<Task["block"]>(
    task.state === "Proposed" && task.suggestedTime ? "Flexible" : task.block,
  );
  const [date, setDate] = useState(
    data.time ? data.day : task.suggestedDay || today,
  );
  const [time, setTime] = useState(data.time || task.suggestedTime || "");
  const [minutes, duration] = useState(String(task.duration));
  const [approval, confirm] = useState(false);
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const saving = useRef(false);
  const stale = !!row && !entries.some((r) => r.op === row.op);
  const protect =
    !!row && (task.block === "Protected" || task.block === "Fixed");
  const proposed = task.state === "Proposed";
  const booking = block !== "Unscheduled";
  const candidate: Draft = {
    ...data,
    text: text.trim(),
    day: booking ? date : data.time || !row ? today : data.day,
    time: booking ? time : null,
    task: {
      ...task,
      state: "Open",
      duration: booking ? Number(minutes) : task.duration,
      block,
    },
  };
  const changed =
    data.text !== candidate.text ||
    data.day !== candidate.day ||
    data.time !== candidate.time ||
    task.duration !== candidate.task!.duration ||
    task.block !== block;
  const valid = draftSchema.safeParse(candidate).success;
  const clashes = valid ? conflicts(candidate, entries, row?.id) : [];
  const now = { day: today, time: local()[1] };
  const option = clashes.length
    ? replacement(candidate, entries, row?.id, now)
    : undefined;
  function edit() {
    confirm(false);
    warn("");
  }
  async function commit(next: Draft, move?: Row) {
    if (stale || saving.current) return;
    saving.current = true;
    lock(true);
    warn("");
    try {
      await save(next, move ?? row);
      if (!move) close(next);
      else confirm(false);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not save this change.");
    } finally {
      saving.current = false;
      lock(false);
    }
  }
  const action = booking
    ? row?.data.time
      ? "Approve change"
      : "Approve block"
    : proposed
      ? "Accept unscheduled"
      : row?.data.time
        ? "Approve removal from week"
        : "Save changes";
  return (
    <Modal
      title={proposed ? "Review proposal" : row ? "Edit task" : "New block"}
      close={() => {
        if (!saving.current) close();
      }}
    >
      <div className="planEditor">
        {proposed && (
          <p>
            No time will be booked without approval.
            {task.suggestedDay &&
              " Suggested date: " + formatDate(task.suggestedDay) + "."}
          </p>
        )}
        <fieldset disabled={busy || stale} onChange={edit}>
          <label>
            Task title
            <input
              data-start
              maxLength={8000}
              value={text}
              onChange={(e) => title(e.target.value)}
            />
          </label>
          <label>
            Block type
            <select
              value={block}
              onChange={(e) => setBlock(e.target.value as Task["block"])}
            >
              <option>Unscheduled</option>
              <option>Flexible</option>
              <option>Fixed</option>
              <option value="Protected">Protected downtime</option>
            </select>
          </label>
          {booking && (
            <>
              <label>
                Date
                <input
                  type="date"
                  value={date}
                  min="1900-01-01"
                  max="9999-12-31"
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <div className="pair">
                <label>
                  Start time
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </label>
                <label>
                  Duration in minutes
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={minutes}
                    onChange={(e) => duration(e.target.value)}
                  />
                </label>
              </div>
              <p className="fine">
                {valid
                  ? formatDate(date) +
                    " · " +
                    range(time, Number(minutes)) +
                    " IST"
                  : "Choose a date, start time and 1–1,440 minutes."}
              </p>
            </>
          )}
          {!booking && (
            <p className="fine">
              Keep this task off the calendar. No time will be reserved.
            </p>
          )}
        </fieldset>
        {stale && (
          <p role="alert">
            This task changed. Close and reopen it to review the latest version.
          </p>
        )}
        {!stale && clashes.length > 0 && (
          <div className="planConflict">
            <strong>Scheduling conflict</strong>
            {clashes.map((other) => {
              const slot = other.data;
              const shift =
                block !== "Flexible" &&
                replacement(slot, entries, other.id, now, candidate);
              return (
                <div key={other.id}>
                  <p>
                    {slot.text} · {slot.task!.block} · {formatDate(slot.day)} ·{" "}
                    {range(slot.time!, slot.task!.duration)}
                  </p>
                  {shift && (
                    <>
                      <p className="fine">
                        Move this session separately? Your {block.toLowerCase()}{" "}
                        block will still need approval.
                      </p>
                      <button
                        className="sub wide"
                        disabled={busy}
                        onClick={() => commit(shift, other)}
                      >
                        Approve move · {formatDate(shift.day)} ·{" "}
                        {range(shift.time!, shift.task!.duration)}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
            {option ? (
              <button
                className="sub wide"
                disabled={busy}
                onClick={() => {
                  edit();
                  setDate(option.day);
                  setTime(option.time!);
                }}
              >
                Try {formatDate(option.day)} ·{" "}
                {range(option.time!, option.task!.duration)}
              </button>
            ) : (
              <p className="fine">
                Choose a free time or keep this task unscheduled. Other
                commitments stay in place.
              </p>
            )}
          </div>
        )}
        {protect && (
          <label className="planCheck">
            <input
              type="checkbox"
              disabled={busy || stale}
              checked={approval}
              onChange={(e) => confirm(e.target.checked)}
            />
            I approve changing this {task.block.toLowerCase()} commitment.
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="primary wide"
          disabled={
            !valid ||
            busy ||
            stale ||
            !!clashes.length ||
            (protect && !approval) ||
            (!proposed && !!row && !changed)
          }
          onClick={() => commit(candidate)}
        >
          {action}
        </button>
        {proposed && (
          <button
            className="sub wide"
            disabled={!valid || busy || stale}
            onClick={() =>
              commit({
                ...data,
                text: text.trim(),
                task: {
                  ...task,
                  duration: candidate.task!.duration,
                  ...(booking
                    ? { suggestedDay: date, suggestedTime: time }
                    : { suggestedTime: undefined }),
                },
              })
            }
          >
            Save proposal only
          </button>
        )}
        {row && !proposed && !protect && (
          <button
            className="sub wide"
            disabled={busy || stale || !valid || changed}
            onClick={() =>
              commit({ ...data, task: { ...task, state: "Done" } })
            }
          >
            Mark done
          </button>
        )}
        {task.proposal && (
          <p className="fine">Original proposal · {task.proposal}</p>
        )}
      </div>
    </Modal>
  );
}
