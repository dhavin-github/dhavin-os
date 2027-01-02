import { useRef, useState } from "react";
import { approveCard, example, route, type Card } from "./intents";
import { localProvider } from "./provider";
import MemoryConversation from "./conversationUI";
import { local, type Row } from "./records";
import { uuid, write, type Journal } from "./store";
import { NutritionDetails } from "./nutrition/details";
import { isJournal } from "./daily";
import "./assistant.css";

type Proposal = {
  card: Card;
  op: string;
  recorded?: Row;
  dismissed?: boolean;
  undone?: boolean;
};
type Exchange = {
  id: string;
  question: string;
  proposals: Proposal[];
  provider: string;
  kept?: Row;
};
function review(
  question: string,
  cards: Card[],
  provider = "Local rules",
): Exchange {
  return {
    id: uuid(),
    question,
    proposals: cards.map((card) => ({ card, op: uuid() })),
    provider,
  };
}
function state(p: Proposal) {
  return p.undone
    ? "Undone"
    : p.dismissed
      ? "Dismissed"
      : p.recorded
        ? p.card.kind === "Task"
          ? "Proposed · in Inbox, unscheduled"
          : "Recorded"
        : p.card.message;
}
function transcript(t: Exchange) {
  return [
    t.question,
    t.provider,
    ...t.proposals.map((p) => p.card.kind + " · " + state(p)),
  ].join("\n");
}
type Props = {
  initial: string;
  entries: Row[];
  privateMode: boolean;
  store: Journal;
  onUsed: (remaining: string) => void;
  inspect: (row: Row) => void;
};
export default function Assistant({
  initial,
  entries,
  privateMode,
  store,
  onUsed,
  inspect,
}: Props) {
  const [first] = useState(() => {
    if (!initial.trim() || privateMode) return;
    try {
      return review(initial, route(initial, entries));
    } catch {
      return;
    }
  });
  const invalid = !!initial.trim() && !privateMode && !first;
  const [draft, edit] = useState(invalid ? initial : "");
  const [turns, set] = useState<Exchange[]>(() => (first ? [first] : []));
  const [error, warn] = useState(
    invalid
      ? "Split this request into shorter statements. Review up to eight at once."
      : "",
  );
  const [busy, lock] = useState(false);
  const [memories, showMemories] = useState(false);
  const pending = useRef(false);
  const saved = entries.filter((r) => r.data.kind === "Conversation");
  const recent = entries
    .filter((r) => isJournal(r.data) || r.data.meal)
    .sort((a, b) => b.updated.localeCompare(a.updated))[0];
  async function run(fn: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    lock(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not apply. Review the request and try again.",
      );
    } finally {
      pending.current = false;
      lock(false);
    }
  }
  function send(model: boolean) {
    const input = draft.trim();
    if (!input || (model && privateMode)) return;
    void run(async () => {
      const labels = model ? await localProvider.extract(input) : undefined;
      const t = review(
        input,
        route(input, entries, labels),
        model ? "Local model labels · checked by rules" : "Local rules",
      );
      set((old) => [t, ...old]);
      edit("");
    });
  }
  function update(t: Exchange, p: Proposal, changes: Partial<Proposal>) {
    set((old) =>
      old.map((item) =>
        item.id !== t.id
          ? item
          : {
              ...item,
              proposals: item.proposals.map((v) =>
                v.op === p.op ? { ...v, ...changes } : v,
              ),
            },
      ),
    );
  }
  function resolve(t: Exchange, p: Proposal, changes: Partial<Proposal>) {
    update(t, p, changes);
    // Return unreviewed and unsupported clauses to Today, never a saved one.
    if (t.id === first?.id)
      onUsed(
        t.proposals
          .filter(
            (item) => item.op !== p.op && !item.recorded && !item.dismissed,
          )
          .map((item) => item.card.source)
          .join("\n"),
      );
  }
  function undo(row: Row) {
    if (privateMode) throw Error("Read-only conversation.");
    return write(
      {
        previous: row,
        data: row.data,
        op: uuid(),
        source: "Undo",
        original: "Undo",
      },
      store,
    );
  }
  function keep(t: Exchange) {
    if (privateMode) return;
    void run(async () => {
      const [day, time] = local();
      const text = transcript(t);
      const kept = await write(
        {
          op: uuid(),
          source: "Manual",
          original: text,
          data: { kind: "Conversation", text, day, time, topic: "" },
        },
        store,
      );
      set((old) => old.map((v) => (v.id === t.id ? { ...v, kept } : v)));
    });
  }
  if (memories && !privateMode && !store.demo)
    return (
      <MemoryConversation
        entries={entries}
        initial={
          draft ||
          (first?.proposals.length === 1 &&
          first.proposals[0].card.kind === "Unsupported"
            ? first.question
            : "")
        }
        back={() => showMemories(false)}
      />
    );
  return (
    <section className={"assistant" + (turns.length ? " reviewing" : "")}>
      {!privateMode && !store.demo && (
        <button
          type="button"
          className="sub"
          disabled={busy}
          onClick={() => showMemories(true)}
        >
          Ask memories
        </button>
      )}
      <p className="fine">
        {privateMode
          ? "Read-only. This conversation stays in this dialog. No records, model requests or actions. Close to discard."
          : turns.length
            ? "Temporary chat · Review each action separately."
            : "Local rules, not general AI. Approve each action separately. Chat is temporary unless you keep an exchange."}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(false);
        }}
      >
        <label>
          Message
          <textarea
            aria-label="Message"
            rows={turns.length && !draft ? 1 : 3}
            data-start={!first || undefined}
            autoComplete="off"
            spellCheck={false}
            maxLength={8000}
            value={draft}
            disabled={busy}
            placeholder="What did I log yesterday?"
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send(false);
              }
            }}
          />
        </label>
        {(!turns.length || !!draft.trim()) && (
          <div className="dailyNav">
            <button className="primary" disabled={busy || !draft.trim()}>
              {privateMode ? "Ask" : "Review request"}
            </button>
            {!draft && (
              <button
                type="button"
                disabled={busy}
                onClick={() => edit(example)}
              >
                Try example
              </button>
            )}
            {!privateMode && !!draft.trim() && (
              <button
                type="button"
                disabled={busy || draft.length > 1536}
                onClick={() => send(true)}
              >
                Try local model
              </button>
            )}
          </div>
        )}
        {!privateMode && !!draft.trim() && (
          <p className="fine">
            Experimental model: send only this message to the laptop classifier
            (max 1,536 characters). No saved context. Labels can be wrong; only
            you can approve changes.
          </p>
        )}
      </form>
      {busy && <p role="status">Working locally…</p>}
      {error && <p role="alert">{error}</p>}
      {!privateMode && recent && (
        <button className="chatLink" onClick={() => inspect(recent)}>
          Review or correct latest log
        </button>
      )}
      {turns.map((t) => (
        <section className="exchange" key={t.id}>
          {t.proposals.length > 1 ? (
            <details>
              <summary>
                {t.proposals.length} statements · {t.provider}
              </summary>
              <p className="content">{t.question}</p>
            </details>
          ) : (
            <>
              <p className="content">{t.question}</p>
              <p className="fine">{t.provider}</p>
            </>
          )}
          {t.proposals.map((p) => {
            const c = p.card;
            const active =
              p.recorded && entries.find((r) => r.op === p.recorded?.op);
            return (
              <section key={p.op} className="intent">
                <strong>{c.kind}</strong>
                {(c.data || t.proposals.length > 1) && (
                  <p>{c.data?.text ?? c.source}</p>
                )}
                {c.data && c.kind !== "Task" && (
                  <p className="fine">
                    {c.data.day}
                    {c.data.time ? " · " + c.data.time + " IST" : ""}
                  </p>
                )}
                {c.data?.meal && (
                  <details>
                    <summary>
                      {c.data.meal.totals.kcal == null
                        ? "Energy unknown"
                        : c.data.meal.totals.kcal + " kcal"}{" "}
                      · Review serving
                    </summary>
                    <NutritionDetails data={c.data} />
                  </details>
                )}
                <p aria-live="polite">
                  {privateMode && c.data ? "Read-only · not saved" : state(p)}
                </p>
                {!privateMode && c.data && !p.dismissed && !p.recorded && (
                  <div className="dailyNav">
                    <button
                      className="sub"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const row = await approveCard(
                            c,
                            p.op,
                            store,
                            privateMode,
                          );
                          resolve(t, p, { recorded: row });
                        })
                      }
                    >
                      {c.kind === "Task"
                        ? "Keep in Inbox"
                        : c.duplicate
                          ? "Record separately"
                          : "Record " + c.kind.toLowerCase()}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => resolve(t, p, { dismissed: true })}
                    >
                      Reject
                    </button>
                  </div>
                )}
                {active && !p.undone && (
                  <div className="dailyNav">
                    <button disabled={busy} onClick={() => inspect(active)}>
                      Review or correct
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await undo(active);
                          update(t, p, { undone: true });
                        })
                      }
                    >
                      Undo
                    </button>
                  </div>
                )}
              </section>
            );
          })}
          {!privateMode && (
            <div className="dailyNav">
              <button disabled={busy} onClick={() => edit(t.question)}>
                Reuse wording
              </button>
              {!t.kept && transcript(t).length <= 8000 && (
                <button disabled={busy} onClick={() => keep(t)}>
                  Keep exchange
                </button>
              )}
              {!t.kept && (
                <p className="fine">
                  {transcript(t).length > 8000
                    ? "Exchange too long to save."
                    : "Keeping saves your whole message, including rejected clauses, and the current summary in History and backups."}
                </p>
              )}
              {t.kept && entries.some((r) => r.op === t.kept?.op) && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await undo(t.kept!);
                      set((old) =>
                        old.map((v) =>
                          v === t ? { ...v, kept: undefined } : v,
                        ),
                      );
                    })
                  }
                >
                  Undo kept exchange
                </button>
              )}
            </div>
          )}
        </section>
      ))}
      {!privateMode && (
        <details>
          <summary>Conversation history ({saved.length})</summary>
          <p className="fine">
            Keep exchange saves this question and the displayed response summary
            in History and backups. Undo retains revisions.
          </p>
          {saved.map((r) => (
            <p className="savedChat" key={r.id}>
              {r.data.day} · {r.data.text}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
