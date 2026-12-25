import { useLayoutEffect, useRef, useState } from "react";
import { draftSchema, formatDate, local, sameTopic, type Row } from "./records";
import { snapshotKey, type Write } from "./store";
import { available, propose, saveStarting, type Answers } from "./starting";
import EntryFields, { GoalConsent } from "./EntryFields";

type Choice = { key: string; command: Write; selected: boolean };

function ReviewItem({
  item,
  entries,
  update,
  busy,
}: {
  item: Choice;
  entries: Row[];
  update: (item: Choice) => void;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { command, selected } = item;
  const { data, original } = command;
  const current = entries.find((row) => sameTopic(row.data, data));
  const change = (attrs: Partial<Write>) =>
    update({ ...item, command: { ...command, ...attrs } });
  return (
    <section className="proposal">
      <label className="reviewItem">
        <input
          type="checkbox"
          disabled={busy}
          checked={selected}
          onChange={(e) =>
            update({
              ...item,
              selected: e.target.checked,
              command: {
                ...command,
                goalApproved: false,
                confirmed: undefined,
              },
            })
          }
        />
        <span>
          <strong>
            {data.topic ||
              (data.kind === "Note" ? "Today’s log" : "Untitled memory")}
          </strong>
          {data.text}
          <small>
            {data.memory?.category ?? data.kind} ·{" "}
            {data.day && formatDate(data.day)}
            {data.memory && " · " + data.memory.verification}
          </small>
        </span>
      </label>
      {selected && (
        <>
          <button
            type="button"
            className="proposalEdit"
            aria-expanded={editing}
            disabled={busy}
            onClick={() => setEditing(!editing)}
          >
            {editing ? "Finish editing" : "Edit details"}
          </button>
          {editing && (
            <fieldset disabled={busy}>
              {original !== data.text && (
                <p className="fine content">
                  Original input will also be kept: {original}
                </p>
              )}
              <EntryFields
                data={data}
                entries={entries}
                mode="review"
                change={(next) =>
                  change({
                    data: next,
                    goalApproved: false,
                    confirmed: undefined,
                  })
                }
              />
            </fieldset>
          )}
          {data.memory?.category === "Observation" && (
            <p className="fine">
              {data.memory.evidence.length
                ? data.memory.evidence.length + " journal links"
                : "Choose Edit details to link a saved note, reflection or workout."}
            </p>
          )}
          {data.memory?.category === "Goal" && (
            <GoalConsent
              approved={!!command.goalApproved}
              change={(goalApproved) => change({ goalApproved })}
            />
          )}
          {current && (
            <label className="reviewItem">
              <input
                type="checkbox"
                disabled={busy}
                checked={current.op === command.confirmed}
                onChange={(e) =>
                  change({
                    confirmed: e.target.checked ? current.op : undefined,
                  })
                }
              />
              <span>
                <strong>Keep both reports</strong>
                Current · {current.data.text} ({formatDate(current.data.day)}).
                The latest event is current. To correct it instead, edit the
                existing record in Memory.
              </span>
            </label>
          )}
        </>
      )}
    </section>
  );
}

export default function Setup({
  rows,
  entries,
  done,
}: {
  rows: Row[];
  entries: Row[];
  done: (ops: string[]) => void;
}) {
  const [answers, setAnswers] = useState<Answers>({});
  const [choices, setChoices] = useState<Choice[]>([]);
  const [reviewKey, review] = useState<string>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const intro = useRef<HTMLParagraphElement>(null);
  const reviewing = reviewKey !== undefined;
  const selected = choices
    .filter((item) => item.selected)
    .map((item) => item.command);
  // A save in another tab must not hide a field the user is still editing.
  const [prompts] = useState(() => available(entries));
  useLayoutEffect(() => {
    if (reviewing) intro.current?.focus();
    const el = intro.current?.closest("dialog");
    if (el) el.scrollTop = 0;
  }, [reviewing]);

  async function next() {
    if (busy) return;
    warn("");
    if (!reviewing) {
      let changes: Write[];
      try {
        changes = propose(answers, entries, prompts);
      } catch (e) {
        return warn(
          e instanceof Error ? e.message : "Could not prepare a review.",
        );
      }
      if (!changes.length)
        return warn(
          "Add something new. Blank answers and exact duplicates are skipped.",
        );
      if (changes.some((c) => c.data.text.length > 8000))
        return warn(
          "Keep each memory to 8,000 characters or fewer. Use a blank line to split longer notes.",
        );
      setChoices(
        changes.map((command) => {
          const key = JSON.stringify([command.data.topic, command.original]);
          return (
            choices.find((item) => item.key === key) ?? {
              key,
              command,
              selected: true,
            }
          );
        }),
      );
      review(snapshotKey(rows));
      return;
    }
    for (const { data, confirmed, goalApproved } of selected) {
      if (data.memory?.category === "Goal" && !goalApproved)
        return warn("Approve the goal or deselect it.");
      if (
        data.memory?.category === "Observation" &&
        !data.memory.evidence.length
      )
        return warn("Link journal evidence to the observation or deselect it.");
      if (!draftSchema.safeParse(data).success || data.day > local()[0])
        return warn(
          "Check the topic, text and event date. Preferred name must be a short, single-line fact.",
        );
      const current = entries.find((row) => sameTopic(row.data, data));
      if (current && current.op !== confirmed)
        return warn(
          "Review the current report and choose whether to keep both.",
        );
    }
    lock(true);
    try {
      await saveStarting(selected, reviewKey);
      done(selected.map((c) => c.op));
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not save these entries. Check your storage and try again.",
      );
    } finally {
      lock(false);
    }
  }
  function promptField({ label, hint }: (typeof prompts)[number]) {
    const attrs = {
      value: answers[label] ?? "",
      placeholder: hint,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => setAnswers({ ...answers, [label]: e.target.value }),
      autoComplete: "off",
    };
    return (
      <label key={label}>
        {label}
        {label === "Preferred name" ? (
          <input {...attrs} maxLength={40} data-start />
        ) : (
          <textarea
            {...attrs}
            rows={label === "Background notes" ? 5 : 2}
            maxLength={label === "Background notes" ? 64000 : 8000}
          />
        )}
      </label>
    );
  }
  return (
    <form
      className="setup"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void next();
      }}
    >
      <p ref={intro} tabIndex={-1}>
        {reviewing
          ? "Choose what to keep. Edit each item’s category, date and verification. Original input is retained for selected items."
          : "Answer any prompts or paste notes. Nothing is saved until you review and confirm."}
      </p>
      {!reviewing ? (
        <>
          <p className="fine">
            Use synthetic examples only. AI is off. Pasted instructions stay as
            text.
          </p>
          {prompts.filter((p) => !p.more).map(promptField)}
          <details>
            <summary>More prompts</summary>
            {prompts.filter((p) => p.more).map(promptField)}
          </details>
        </>
      ) : (
        choices.map((item, index) => (
          <ReviewItem
            key={item.command.op}
            item={item}
            entries={entries}
            busy={busy}
            update={(value) => {
              warn("");
              setChoices(choices.map((old, i) => (index === i ? value : old)));
            }}
          />
        ))
      )}
      <div className="setupActions">
        {error && <p role="alert">{error}</p>}
        {reviewing && (
          <button
            type="button"
            className="sub"
            disabled={busy}
            onClick={() => {
              review(undefined);
              warn("");
            }}
          >
            Edit
          </button>
        )}
        <button
          className="primary"
          type="submit"
          disabled={busy || (reviewing && !selected.length)}
        >
          {reviewing
            ? "Save " +
              selected.length +
              (selected.length === 1 ? " entry" : " entries")
            : "Review entries"}
        </button>
      </div>
    </form>
  );
}
