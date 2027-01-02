import { useEffect, useMemo, useRef, useState } from "react";
import { askMemories } from "./provider";
import { refs, type ConversationInput } from "./conversation";
import {
  confirmedSources,
  selectPassages,
  type Source,
} from "./conversationSources";
import type { Row } from "./records";

type Props = { entries: Row[]; back: () => void; initial: string };
type Turn = Awaited<ReturnType<typeof askMemories>> & { question: string };

export default function MemoryConversation({ entries, ...props }: Props) {
  const sources = useMemo(() => confirmedSources(entries), [entries]);
  // A corrected, withdrawn or superseded report invalidates the transcript,
  // the current selection and any pending response, including across tabs.
  return (
    <Session
      key={sources.map((s) => s.op).join("/")}
      sources={sources}
      {...props}
    />
  );
}

function Session({
  sources,
  back,
  initial,
}: Omit<Props, "entries"> & { sources: Source[] }) {
  const [selected, select] = useState<string[]>([]);
  const [query, filter] = useState("");
  const [draft, edit] = useState(initial.length <= 320 ? initial : "");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [includePrior, share] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const last = turns[0];
  const memories = selectPassages(sources, selected);
  const visible = sources.filter(
    ({ passage: m, op }) =>
      selected.includes(op) ||
      [m.topic, m.category, m.text].some((v) =>
        v.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const ready = !!draft.trim() && !!selected.length && !busy;

  useEffect(() => () => pending.current?.abort(), []);
  function clear() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setTurns([]);
    setError("");
    share(false);
  }
  async function send(model: boolean) {
    if (!ready || pending.current) return;
    const question = draft.trim();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    const request: ConversationInput = { question, memories };
    if (last?.refs.length && (!model || includePrior))
      request.previous = { question: last.question, refs: last.refs };
    try {
      const answer = await askMemories(request, model, controller.signal);
      if (controller.signal.aborted) return;
      setTurns((old) => [{ question, ...answer }, ...old]);
      share(answer.via === "model" && !!answer.refs.length);
      edit("");
    } catch {
      if (!controller.signal.aborted)
        setError(
          "I couldn’t read that question. Try plain text up to 320 characters.",
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section className="assistant memoryConversation">
      <div className="memoryBar">
        <h3>Ask memories</h3>
        <button type="button" className="chatLink" onClick={back}>
          Back to assistant
        </button>
      </div>
      <p className="fine">
        Read-only. Pick up to four current, confirmed memories (500 characters
        each). Changing sources or leaving clears this chat.
      </p>
      {!sources.length ? (
        <p className="savedChat">
          No eligible memories yet. In Memory, review a short entry and set
          Verification to Confirmed.
        </p>
      ) : (
        <>
          {sources.length > 4 && (
            <label>
              Find a source
              <input
                autoComplete="off"
                type="search"
                value={query}
                onChange={(event) => filter(event.target.value)}
              />
            </label>
          )}
          <fieldset className="memoryPicker">
            <legend>Sources · {selected.length} of 4 selected</legend>
            <div className="memoryChoices">
              {!visible.length && <p>No matching sources.</p>}
              {visible.map(({ op, passage: m, archiveLabel }) => {
                const index = selected.indexOf(op);
                return (
                  <label key={op}>
                    <input
                      type="checkbox"
                      checked={index !== -1}
                      disabled={index === -1 && selected.length === refs.length}
                      onChange={() => {
                        clear();
                        select(
                          index === -1
                            ? [...selected, op]
                            : selected.filter((id) => id !== op),
                        );
                      }}
                    />
                    <span>
                      <b>
                        {index !== -1 && "[" + refs[index] + "] "}
                        {m.topic}
                      </b>{" "}
                      · {m.category}
                      <small>{m.day} · Confirmed</small>
                      {archiveLabel && (
                        <span className="archiveContext">{archiveLabel}</span>
                      )}
                      <span className="sourceText">{m.text}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(false);
            }}
          >
            <label>
              Memory question
              <textarea
                rows={2}
                autoComplete="off"
                spellCheck={false}
                maxLength={320}
                placeholder={
                  last ? "When was that?" : "What should I focus on?"
                }
                value={draft}
                disabled={busy}
                onChange={(event) => edit(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void send(false);
                  }
                }}
              />
            </label>
            <p className="fine">
              Enter searches in this tab. Ask Qwen sends the question and
              checked wording, topics, dates, categories and confirmation status
              to the local model for source selection only. Archive labels stay
              in this tab.
            </p>
            {!!last?.refs.length && (
              <label className="sharePrior">
                <input
                  type="checkbox"
                  checked={includePrior}
                  disabled={busy}
                  onChange={(event) => share(event.target.checked)}
                />
                Include the last question and citations with Qwen
              </label>
            )}
            <div className="dailyNav">
              <button className="primary" disabled={!ready}>
                Ask locally
              </button>
              <button
                type="button"
                className="sub"
                disabled={!ready}
                onClick={() => void send(true)}
              >
                Ask Qwen
              </button>
              {(last || busy) && (
                <button type="button" onClick={clear}>
                  {busy ? "Cancel" : "Clear chat"}
                </button>
              )}
            </div>
          </form>
          {busy && <p role="status">Checking selected memories…</p>}
          {error && <p role="alert">{error}</p>}
          <div aria-live="polite" aria-relevant="additions">
            {turns.map((t, i) => (
              <article className="exchange" key={turns.length - i}>
                <p className="content">{t.question}</p>
                <p className="memoryAnswer">{t.answer}</p>
                <p className="fine">
                  {t.via === "model"
                    ? t.refs.length
                      ? "Qwen selected sources · wording from saved text"
                      : "Qwen found no matching source"
                    : t.via === "fallback"
                      ? "Qwen unavailable or answer not verified · used local search"
                      : "Local search · no model"}
                </p>
                {!!t.refs.length && (
                  <ul className="memoryCitations">
                    {t.refs.map((id) => {
                      const index = refs.indexOf(id);
                      const m = memories[index];
                      const row = sources.find(
                        (s) => s.op === selected[index],
                      )!;
                      return (
                        <li key={id}>
                          [{id}] {m.topic} · {m.day} · revision {row.revision}
                          {row.archiveLabel && (
                            <span className="archiveContext">
                              {row.archiveLabel}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
