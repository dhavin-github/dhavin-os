import { useState, useRef, useLayoutEffect } from "react";
import { type Row } from "./records";
import { snapshotKey, type Write } from "./store";
import { available, propose, saveStarting, type Answers } from "./starting";

const choiceKey = ({ data }: Write) => JSON.stringify([data.topic, data.text]);
export default function Setup({
  rows,
  entries,
  done,
}: {
  rows: Row[];
  entries: Row[];
  done: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>({});
  const [preview, setPreview] = useState<{ changes: Write[]; key: string }>();
  const [excluded, setExcluded] = useState<string[]>([]);
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const intro = useRef<HTMLParagraphElement>(null);
  const selected =
    preview?.changes.filter((r) => !excluded.includes(choiceKey(r))) ?? [];
  useLayoutEffect(() => {
    if (preview) intro.current?.focus();
    const el = intro.current?.closest("dialog");
    if (el) el.scrollTop = 0;
  }, [preview]);
  async function next() {
    if (busy) return;
    warn("");
    if (!preview) {
      const changes = propose(answers, entries);
      if (!changes.length) {
        warn(
          "Add something new. Blank answers and exact duplicates are skipped.",
        );
        return;
      }
      if (changes.length > 80) {
        warn("Review up to 80 items at once. Try a smaller batch.");
        return;
      }
      if (changes.some((c) => c.data.text.length > 8000)) {
        warn(
          "Keep each memory to 8,000 characters or fewer. Use a blank line to split longer notes.",
        );
        return;
      }

      setPreview({ changes, key: snapshotKey(rows) });
      return;
    }
    lock(true);
    try {
      await saveStarting(selected, preview.key);
      done();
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
  return (
    <form
      className="setup"
      onSubmit={(e) => {
        e.preventDefault();
        void next();
      }}
    >
      <p ref={intro} tabIndex={-1}>
        {preview
          ? "Keep only the entries you want. The app will save the selected text exactly as shown."
          : "Answer any prompts or paste notes below. Blank answers and duplicates are skipped. Nothing is saved until you confirm."}
      </p>
      {!preview ? (
        <>
          <p className="fine">
            Saved in this browser only. Use non-sensitive examples. AI is off
            and pasted instructions stay as text.
          </p>
          {available(entries).map(({ label, hint }) => {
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
          })}
        </>
      ) : (
        preview.changes.map((item) => {
          const { op, data } = item;
          const choice = choiceKey(item);
          return (
            <label className="reviewItem" key={op}>
              <input
                type="checkbox"
                disabled={busy}
                checked={!excluded.includes(choice)}
                onChange={(e) =>
                  setExcluded(
                    e.target.checked
                      ? excluded.filter((x) => x !== choice)
                      : [...excluded, choice],
                  )
                }
              />
              <span>
                <strong>
                  {data.topic || "Today’s log"} · {data.kind}
                </strong>
                {data.text}
              </span>
            </label>
          );
        })
      )}
      <div className="setupActions">
        {error && <p role="alert">{error}</p>}
        {preview && (
          <button
            type="button"
            className="sub"
            disabled={busy}
            onClick={() => {
              setPreview(undefined);
              warn("");
            }}
          >
            Edit
          </button>
        )}
        <button
          className="primary"
          type="submit"
          disabled={busy || (!!preview && !selected.length)}
        >
          {preview
            ? "Save " +
              selected.length +
              (selected.length === 1 ? " entry" : " entries")
            : "Review entries"}
        </button>
      </div>
    </form>
  );
}
