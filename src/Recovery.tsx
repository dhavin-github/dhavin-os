import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, LockKeyhole, Upload } from "lucide-react";
import {
  checkRestore,
  decrypt,
  encrypt,
  maxBytes,
  readable,
  recordBackupRequest,
  restore,
} from "./backup";
import { latest, local, type Row } from "./records";
import { snapshotKey, type Journal } from "./store";

const timestamp = (value: string) =>
  new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" }) +
  " IST";

function download(data: string, extension: string, demo: boolean) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/octet-stream" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download =
    (demo ? "dhavin-demo-" : "dhavin-profile-") + local()[0] + extension;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export default function Recovery({
  rows,
  store,
  done,
}: {
  rows: Row[];
  store: Journal;
  done: () => void;
}) {
  const demo = store.demo;
  const receipt = useLiveQuery(
    async () => (await store.recovery.get("lastBackup")) ?? null,
    [store],
  );
  const [pass, password] = useState("");
  const [confirm, repeat] = useState("");
  const [file, select] = useState<File>();
  const [mode, setMode] = useState<"save" | "load" | "json">("save");
  const [pending, stage] = useState<{
    value: Awaited<ReturnType<typeof decrypt>>;
    key: string;
    identical: boolean;
  }>();
  const [busy, lock] = useState(false);
  const [notice, say] = useState("");
  const [persistent, persist] = useState<boolean>();
  const [estimate, setEstimate] = useState<StorageEstimate>();
  const stale = pending && pending.key !== snapshotKey(rows);
  const canSubmit = !pending || (!pending.identical && !stale);
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then(persist)
      .catch(() => {});
    navigator.storage
      ?.estimate?.()
      .then(setEstimate)
      .catch(() => {});
  }, []);
  async function act() {
    if (busy || !canSubmit) return;
    say("");
    lock(true);
    try {
      if (mode === "json") download(readable(rows), ".json", demo);
      if (mode === "save") {
        if (pass !== confirm) throw Error("The passphrases do not match.");
        download(await encrypt(rows, pass), ".dhavin", demo);
        try {
          await recordBackupRequest(store, rows);
        } catch {
          say(
            "Download requested, but the current history could not be confirmed. Check your file and back up again.",
          );
          password("");
          repeat("");
          return;
        }
      }
      if (mode === "load") {
        if (pending) {
          await restore(pending.value, pending.key, store);
          done();
        } else {
          if (!file || file.size > maxBytes)
            throw Error("Select a .dhavin backup up to 32 MiB.");
          const value = await decrypt(await file.text(), pass);
          // A different tab may have committed while the file was opening.
          const current = await store.revisions.toArray();
          const key = snapshotKey(current);
          if (key !== snapshotKey(rows))
            throw Error(
              "Records changed while opening the file. Review again.",
            );
          stage({
            value,
            key,
            identical: checkRestore(value.rows, current, store),
          });
        }
      } else say("Download requested. Check the file before relying on it.");
      password("");
      repeat("");
    } catch (error) {
      stage(undefined);
      say(
        error instanceof Error
          ? error.message
          : "Operation failed. Check your device storage.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <p>
        {demo ? "Demo with sample entries." : "Local preview profile."} No sync.
        Clearing site data can erase everything. Backups are encrypted, but the
        live browser database is not.
      </p>
      <p className="fine">
        Asia/Kolkata · {latest(rows).length} entries · {rows.length} revisions
        <br />
        Storage:{" "}
        {persistent === undefined
          ? "unknown"
          : persistent
            ? "persistent"
            : "best effort"}
        {estimate?.usage != null && estimate.quota != null && (
          <>
            {" "}
            · Site estimate: {(estimate.usage / 2 ** 20).toFixed(1)} of{" "}
            {Math.round(estimate.quota / 2 ** 20)} MiB used
          </>
        )}
      </p>
      <p className="backupStatus">
        {receipt === undefined ? (
          "Checking backup history…"
        ) : receipt === null ? (
          "No encrypted backup request recorded for this history."
        ) : (
          <>
            Last encrypted backup requested: {timestamp(receipt.requested)}.{" "}
            {receipt.revisions === rows.length
              ? "Check the file before relying on it."
              : "Records have changed since then."}
          </>
        )}
      </p>
      <div className="tabs">
        {(["save", "load", "json"] as const).map((item, i) => (
          <button
            key={item}
            disabled={busy}
            aria-pressed={item === mode}
            onClick={() => {
              if (item === mode && !pending) return;
              setMode(item);
              say("");
              password("");
              repeat("");
              select(undefined);
              stage(undefined);
            }}
          >
            {["Back up", "Restore", "Export JSON"][i]}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void act();
        }}
      >
        {mode === "save" && (
          <p>
            Keep an encrypted copy off this device. A forgotten passphrase
            cannot be recovered.
          </p>
        )}
        {mode === "json" && (
          <p>
            This readable file includes all revisions, even undone entries. It
            is unencrypted and cannot be imported here.
          </p>
        )}
        {mode === "load" && !pending && (
          <label>
            Encrypted backup
            <input
              required
              type="file"
              disabled={busy}
              accept=".dhavin"
              onChange={(e) => select(e.target.files?.[0])}
            />
          </label>
        )}
        {pending ? (
          <>
            <p>Backup from {timestamp(pending.value.exported)}.</p>
            {stale ? (
              <p role="alert">
                Records changed. Choose Restore to review again.
              </p>
            ) : pending.identical ? (
              <p role="status">
                Verified: all {rows.length} revisions match this profile. No
                replacement needed.
              </p>
            ) : (
              <>
                <p>
                  Replace all {latest(rows).length} current entries and{" "}
                  {rows.length} revisions with{" "}
                  {latest(pending.value.rows).length} entries and{" "}
                  {pending.value.rows.length} revisions? This cannot be undone.
                </p>
                {rows.length > 0 && (
                  <label className="reviewItem">
                    <input type="checkbox" required disabled={busy} />
                    Replace my current history, not merge it
                  </label>
                )}
              </>
            )}
          </>
        ) : (
          mode !== "json" && (
            <>
              <label>
                Passphrase
                <input
                  type="password"
                  disabled={busy}
                  autoComplete="off"
                  required
                  minLength={12}
                  placeholder="At least 12 characters"
                  value={pass}
                  onChange={(e) => password(e.target.value)}
                />
              </label>
              {mode === "save" && (
                <label>
                  Confirm passphrase
                  <input
                    type="password"
                    disabled={busy}
                    autoComplete="off"
                    required
                    minLength={12}
                    value={confirm}
                    onChange={(e) => repeat(e.target.value)}
                  />
                </label>
              )}
            </>
          )
        )}
        {canSubmit && (
          <button
            disabled={busy || (mode !== "load" && !rows.length)}
            className="primary wide"
          >
            {mode === "save" ? (
              <>
                <LockKeyhole />
                Download backup
              </>
            ) : mode === "json" ? (
              <>
                <Download />
                Download unencrypted JSON
              </>
            ) : pending ? (
              "Replace local data"
            ) : (
              <>
                <Upload />
                Review backup
              </>
            )}
          </button>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
      <details>
        <summary>Storage and privacy</summary>
        <p>
          Storage is shared across this site’s profiles. Persistence can reduce
          eviction, but cannot prevent manual clearing. Local records have no
          app-level encryption. Keep sensitive details out of this preview.
          Keyboard dictation may send audio to your keyboard provider.
        </p>
        {!persistent && typeof navigator.storage?.persist === "function" && (
          <button
            className="sub"
            onClick={async () => {
              const ok = await navigator.storage
                ?.persist?.()
                .catch(() => false);
              if (ok) persist(true);
              else
                say(
                  "This browser did not grant persistent storage. Keep independent backups.",
                );
            }}
          >
            Request persistent storage
          </button>
        )}
      </details>
    </>
  );
}
