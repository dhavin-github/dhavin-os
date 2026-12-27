import { isJournal } from "./daily";
import { JournalFields } from "./Journal";
import { useEffect, useRef } from "react";
import {
  formatDate,
  isMemory,
  local,
  memoryCategories,
  memoryOf,
  newMemory,
  type Draft,
  type MemoryInfo,
  type Row,
} from "./records";

export function Evidence({ data, rows }: { data: Draft; rows: Row[] }) {
  return data.memory?.evidence.map((op) => {
    const source = rows.find((r) => r.op === op);
    if (!source) return <p key={op}>Source unavailable. Reopen this memory.</p>;
    const changed = rows.some((r) => r.id === source.id && r.rev > source.rev);
    return (
      <blockquote key={op} className="evidence">
        <strong>
          {source.data.kind} · {formatDate(source.data.day)} · v{source.rev}
        </strong>
        {changed && <div>Earlier revision · source has changed</div>}
        <div className="content">{source.data.text}</div>
      </blockquote>
    );
  });
}

function EvidencePicker({
  entries,
  values,
  set,
}: {
  entries: Row[];
  values: string[];
  set: (values: string[]) => void;
}) {
  const options = entries.filter((r) => isJournal(r.data));
  return (
    <div className="evidencePicker">
      <p className="fine">
        Link the journal entries behind this observation. Each link preserves
        the exact revision you chose.
      </p>
      {values.map((op) => {
        const source = options.find((row) => row.op === op);
        return (
          <div className="evidence" key={op}>
            {source ? (
              <>
                {formatDate(source.data.day)} · {source.data.text}
              </>
            ) : (
              "Source changed. Remove and choose again."
            )}
            <button
              type="button"
              className="sub"
              onClick={() => set(values.filter((v) => v !== op))}
            >
              Remove link
            </button>
          </div>
        );
      })}
      {!options.length ? (
        <p>Save a note, reflection or workout first.</p>
      ) : (
        <label>
          Link evidence
          <select
            value=""
            disabled={values.length >= 12}
            onChange={(e) => set([...values, e.target.value])}
          >
            <option value="" disabled>
              Choose a journal entry
            </option>
            {options
              .filter((r) => !values.includes(r.op))
              .map((r) => (
                <option key={r.op} value={r.op}>
                  {formatDate(r.data.day)} · {r.data.kind} ·{" "}
                  {r.data.text.slice(0, 100)}
                </option>
              ))}
          </select>
        </label>
      )}
    </div>
  );
}

export function GoalConsent({
  approved,
  change,
}: {
  approved: boolean;
  change: (approved: boolean) => void;
}) {
  return (
    <label className="reviewItem">
      <input
        type="checkbox"
        checked={approved}
        onChange={(e) => change(e.target.checked)}
      />
      I approve saving this goal. Nothing will be scheduled.
    </label>
  );
}

export default function EntryFields({
  data,
  entries,
  change,
  mode,
}: {
  data: Draft;
  entries: Row[];
  change: (next: Draft) => void;
  mode: "review" | "create" | "correct";
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (mode !== "review") area.current?.focus();
  }, [mode]);
  const memory = isMemory(data) ? memoryOf(data) : undefined;
  const preferredName =
    data.kind === "Context" &&
    data.topic.trim().toLowerCase() === "preferred name";
  const update = (attrs: Partial<Draft>) =>
    change({
      ...data,
      ...(memory && {
        memory: { ...memory, verification: "Unverified" as const },
      }),
      ...attrs,
    });
  return (
    <>
      {memory && (
        <>
          {mode !== "correct" &&
            (mode === "review" || data.kind === "Context") && (
              <label>
                Category
                <select
                  value={memory.category}
                  onChange={(e) => {
                    const category = e.target.value as MemoryInfo["category"];
                    update({
                      kind:
                        category === "Preference" ? "Preference" : "Context",
                      memory: newMemory(category),
                      topic:
                        data.topic === "Background notes" || preferredName
                          ? ""
                          : data.topic,
                    });
                  }}
                >
                  {memoryCategories
                    .filter((c) => mode === "review" || c !== "Preference")
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
            )}
          <label>
            Topic
            <input
              readOnly={mode === "correct"}
              required
              maxLength={80}
              value={data.topic}
              placeholder={
                data.kind === "Preference"
                  ? "Workout time"
                  : "Give this memory a short title"
              }
              onChange={(e) => update({ topic: e.target.value })}
            />
          </label>
        </>
      )}
      <label>
        {data.kind === "Preference" ? "Preference" : "Details"}
        <textarea
          ref={area}
          data-start={mode !== "review" ? true : undefined}
          rows={mode === "review" ? 3 : 4}
          required
          maxLength={preferredName ? 40 : 8000}
          placeholder={
            data.kind === "Workout"
              ? "Activity, duration and any notes"
              : "Write here…"
          }
          value={data.text}
          onChange={(e) => update({ text: e.target.value })}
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
            value={data.day}
            onChange={(e) => update({ day: e.target.value, time: null })}
          />
        </label>
        <label>
          Time (IST, optional)
          <input
            type="time"
            value={data.time ?? ""}
            onChange={(e) => update({ time: e.target.value || null })}
          />
        </label>
      </div>
      {isJournal(data) && mode !== "review" && (
        <JournalFields data={data} change={change} />
      )}
      {memory?.category === "Observation" && (
        <EvidencePicker
          entries={entries}
          values={memory.evidence}
          set={(evidence) =>
            update({
              memory: { ...memory, verification: "Unverified", evidence },
            })
          }
        />
      )}
      {memory && (
        <label>
          Verification
          <select
            value={memory.verification}
            onChange={(e) =>
              update({
                memory: {
                  ...memory,
                  verification: e.target.value as MemoryInfo["verification"],
                },
              })
            }
          >
            <option>Unverified</option>
            <option value="Confirmed">Confirmed by me</option>
          </select>
        </label>
      )}
    </>
  );
}
