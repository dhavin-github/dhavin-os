import { useEffect, useState } from "react";
import { Download, LockKeyhole, Upload } from "lucide-react";
import { decrypt, encrypt, maxBytes, readable, restore } from "./backup";
import { latest, local, type Row } from "./records";
import { snapshotKey, type Journal } from "./store";

function download(data: string, extension: string) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/octet-stream" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "dhavin-" + local()[0] + extension;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export default function Recovery({
  rows,
  store,
  demo,
  done,
}: {
  rows: Row[];
  store: Journal;
  demo: boolean;
  done: () => void;
}) {
  const [pass, password] = useState("");
  const [confirm, repeat] = useState("");
  const [file, select] = useState<File>();
  const [mode, setMode] = useState<"save" | "load" | "json">("save");
  const [pending, stage] = useState<{
    value: Awaited<ReturnType<typeof decrypt>>;
    key: string;
  }>();
  const [busy, lock] = useState(false);
  const [notice, say] = useState("");
  const [persistent, persist] = useState(false);
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then(persist)
      .catch(() => {});
  }, []);
  async function act() {
    if (busy) return;
    say("");
    lock(true);
    try {
      if (mode === "json") download(readable(rows), ".json");
      if (mode === "save") {
        if (pass !== confirm) throw Error("The passphrases do not match.");
        download(await encrypt(rows, pass), ".dhavin");
      }
      if (mode === "load") {
        if (pending) {
          await restore(pending.value, pending.key, store);
          done();
        } else {
          if (!file || file.size > maxBytes)
            throw Error("Select a .dhavin backup up to 32 MiB.");
          const value = await decrypt(await file.text(), pass);
          if (demo !== value.rows.some((r) => r.source === "Sample"))
            throw Error(
              "This backup belongs to the other profile. Switch profiles first.",
            );
          stage({
            value,
            key: snapshotKey(rows),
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
        {demo ? "Demo with sample entries." : "Local preview profile."} Records
        stay in this browser profile. There’s no sync. Clearing site data can
        erase everything.
      </p>
      <p className="fine">
        Asia/Kolkata · {latest(rows).length} entries · {rows.length} revisions
      </p>
      <div className="tabs">
        {(["save", "load", "json"] as const).map((item, i) => (
          <button
            key={item}
            disabled={busy}
            aria-pressed={item === mode}
            onClick={() => {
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
              accept=".dhavin"
              onChange={(e) => select(e.target.files?.[0])}
            />
          </label>
        )}
        {pending ? (
          <p>
            Backup from{" "}
            {new Date(pending.value.exported).toLocaleString("en-GB", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST. Replace all {latest(rows).length} current entries and their
            history with {latest(pending.value.rows).length} entries and{" "}
            {pending.value.rows.length} revisions? This cannot be undone.
          </p>
        ) : (
          mode !== "json" && (
            <>
              <label>
                Passphrase
                <input
                  type="password"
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
        <p role="status">{notice}</p>
      </form>
      <details>
        <summary>Storage and privacy</summary>
        <p>
          Browser storage is {persistent ? "persistent" : "best effort"}. Local
          records have no app-level encryption. Keep sensitive details out of
          this preview. Keyboard dictation may send audio to your keyboard
          provider.
        </p>
        {!persistent && (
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
