import { useLayoutEffect, useRef, useState } from "react";
import { draftSchema, formatDate, local, sameTopic, type Row } from "./records";
import { snapshotKey, type Write } from "./store";
import { available, propose, saveStarting, type Answers } from "./starting";
import { DocumentPicker } from "./DocumentPicker";
import { fromDocuments, retention, type DocumentPreview } from "./documents";
import EntryFields, { GoalConsent } from "./EntryFields";
import { archiveDetails, sameDocument } from "./archive";

type Choice = {
  key: string;
  command: Write;
  selected: boolean;
  similarTo?: string;
  distinct?: boolean;
};

export type Resume = {
  answers: Answers;
  docs: DocumentPreview[];
  choices: Choice[];
};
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
  const archive = data.document?.archive;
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
              distinct: false,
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
      {data.document && (
        <p className="fine">
          {data.document.format} · {archive ? "item" : "paragraph"}{" "}
          {data.document.part} · {data.document.fingerprint.slice(0, 8)} ·{" "}
          {data.text !== original
            ? "Edited interpretation"
            : "Source statement"}
        </p>
      )}
      {archive && <p className="fine">{archiveDetails(archive)}</p>}
      {item.similarTo && (
        <details>
          <summary>Possible duplicate · compare wording</summary>
          <p className="fine content">{item.similarTo}</p>
        </details>
      )}
      {selected && (
        <>
          {item.similarTo && (
            <label className="reviewItem">
              <input
                type="checkbox"
                checked={!!item.distinct}
                disabled={busy}
                onChange={(e) =>
                  update({ ...item, distinct: e.target.checked })
                }
              />
              I reviewed the similar wording. Keep this as a distinct memory.
            </label>
          )}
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
              {!data.document && original !== data.text && (
                <p className="fine content">
                  Original input will also be kept: {original}
                </p>
              )}
              <EntryFields
                data={data}
                entries={entries}
                mode="review"
                change={(next) =>
                  update({
                    ...item,
                    distinct: false,
                    command: {
                      ...command,
                      data: next,
                      goalApproved: false,
                      confirmed: undefined,
                    },
                  })
                }
              />
            </fieldset>
          )}
          {data.document && (
            <label className="reviewItem">
              <input
                type="checkbox"
                checked={data.document.quoted}
                disabled={busy}
                onChange={(e) =>
                  change({
                    data: {
                      ...data,
                      document: { ...data.document!, quoted: e.target.checked },
                    },
                  })
                }
              />
              <span>Also retain original excerpt: {original}</span>
            </label>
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
  resume,
  pause,
  protectedProfile,
}: {
  protectedProfile: boolean;
  resume?: Resume;
  pause: (state?: Resume) => void;
  rows: Row[];
  entries: Row[];
  done: (ops: string[]) => void;
}) {
  const [answers, setAnswers] = useState<Answers>(resume?.answers ?? {});
  const [docs, setDocs] = useState<DocumentPreview[]>(resume?.docs ?? []);
  const [skipped, skip] = useState(0);
  const [choices, setChoices] = useState<Choice[]>(resume?.choices ?? []);
  const [reviewKey, review] = useState<string>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const intro = useRef<HTMLParagraphElement>(null);
  const reviewing = reviewKey !== undefined;
  const selected = choices
    .filter((item) => item.selected)
    .map((item) => item.command);
  const vaultRequired =
    !protectedProfile && selected.some((c) => c.data.document?.archive);
  const overlap = selected.some(
    (a, i) =>
      a.data.document?.archive &&
      selected
        .slice(i + 1)
        .some(
          (b) =>
            b.data.document && sameDocument(a.data.document!, b.data.document),
        ),
  );
  const unreviewed = choices.some(
    (c) => c.selected && c.similarTo && !c.distinct,
  );
  // A save in another tab must not hide a field the user is still editing.
  const [prompts] = useState(() =>
    available(
      entries.filter((r) => !resume?.answers[r.data.topic as keyof Answers]),
    ),
  );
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
      let similarItems = new Map<string, string>();
      try {
        changes = propose(answers, entries, prompts);
        skip(0);
        if (docs.length) {
          lock(true);
          const prepared = await fromDocuments(docs, entries, changes);
          skip(prepared.skipped);
          changes = prepared.changes;
          similarItems = prepared.similarItems;
        }
      } catch (e) {
        return warn(
          e instanceof Error ? e.message : "Could not prepare a review.",
        );
      } finally {
        lock(false);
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
          const key = JSON.stringify([
            command.data.topic,
            command.original,
            command.data.document,
          ]);
          const prior = choices.find((item) => item.key === key);
          const similarTo = similarItems.get(command.op);
          return prior
            ? {
                ...prior,
                similarTo,
                distinct: prior.similarTo === similarTo && prior.distinct,
              }
            : {
                key,
                command,
                similarTo,
                selected: !command.data.document,
              };
        }),
      );
      review(snapshotKey(rows));
      return;
    }
    if (vaultRequired || overlap || unreviewed) return;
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
      await saveStarting(selected.map(retention), reviewKey);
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
          ? "Choose what to keep. Edit each item’s category, date and verification. Guided answers keep original input. Document passages start unchecked; only approved wording and references are kept unless you opt into an excerpt."
          : "Answer any prompts or paste notes. Nothing is saved until you review and confirm."}
      </p>
      {reviewing && skipped > 0 && (
        <p className="fine">Skipped {skipped} duplicate document passages.</p>
      )}
      {docs.some((d) => d.items) && (
        <p className="fine">
          Personal archive · each item starts unchecked. Keep a summary or its
          source, not both. Links retain IDs and source fingerprints, not other
          passages. Status, sensitivity, dates and review cues are context only.
          No tasks, journal entries or reminders are created.
          {!protectedProfile &&
            " Enable vault in Data & privacy before saving archive items."}
        </p>
      )}
      {!reviewing ? (
        <>
          <p className="fine">
            Use synthetic examples only. AI is off. Pasted instructions stay as
            text.
          </p>
          <button
            type="button"
            className="sub"
            disabled={busy}
            onClick={() => pause({ answers, docs, choices })}
          >
            Pause until reload
          </button>
          {entries.some(
            (r) =>
              r.data.memory ||
              r.data.kind === "Context" ||
              r.data.kind === "Preference",
          ) && (
            <details>
              <summary>Review existing context</summary>
              {entries
                .filter(
                  (r) =>
                    r.data.kind === "Context" || r.data.kind === "Preference",
                )
                .map((r) => (
                  <p key={r.op}>
                    {r.data.topic} · {r.data.text}
                  </p>
                ))}
            </details>
          )}
          <DocumentPicker
            docs={docs}
            change={(next) => {
              setDocs(next);
              setChoices((old) =>
                old.filter((item) => !item.command.data.document),
              );
            }}
            busy={busy}
            lock={lock}
          />
          <fieldset disabled={busy}>
            {prompts.filter((p) => !p.more).map(promptField)}
            <details>
              <summary>More prompts</summary>
              {prompts.filter((p) => p.more).map(promptField)}
            </details>
          </fieldset>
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
        {reviewing && vaultRequired && (
          <p role="alert">
            Enable vault in Data &amp; privacy before saving archive items.
          </p>
        )}
        {reviewing && overlap && (
          <p role="alert">
            Choose either a summary or its matching source, not both.
          </p>
        )}
        {reviewing && unreviewed && (
          <p role="alert">Review the possible duplicate before saving.</p>
        )}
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
          disabled={
            busy ||
            (reviewing &&
              (!selected.length || vaultRequired || overlap || unreviewed))
          }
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
