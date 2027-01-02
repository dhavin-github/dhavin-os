import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { LockKeyhole } from "lucide-react";
import type { Journal } from "./store";
import type { Contents } from "./vault";
import { checkRestore, decrypt, maxBytes } from "./backup";
import "./vault.css";

const idle = 5 * 60_000,
  hiddenLimit = 30_000;
const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("dhavin-lock-v1")
    : null;

type Render = (data: Contents, lock: () => void) => ReactNode;
export function VaultGate({
  store,
  children,
}: {
  store: Journal;
  children: Render;
}) {
  const [generation, refresh] = useState(0);
  return (
    <SessionView
      key={generation}
      store={store}
      refresh={() => refresh((v) => v + 1)}
    >
      {children}
    </SessionView>
  );
}
function SessionView({
  store,
  refresh,
  children,
}: {
  store: Journal;
  refresh: () => void;
  children: Render;
}) {
  const data = useLiveQuery(async () => {
    try {
      return await store.read();
    } catch {
      return "error" as const;
    }
  }, [store]);
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useCallback(
    (all = false) => {
      if (all) {
        channel?.postMessage("lock");
        void store.lockAll().catch(() => {});
      } else store.forget();
      refresh();
    },
    [store, refresh],
  );
  useEffect(() => {
    if (store.demo) return;
    const onMessage = (ev: MessageEvent) => {
      if (ev.data === "lock") lock();
    };
    channel?.addEventListener("message", onMessage);
    return () => channel?.removeEventListener("message", onMessage);
  }, [lock, store]);
  const protectedView = !!data && data !== "error" && data.protected;
  useEffect(() => {
    if (data === null || data === "error") store.forget();
  }, [data, store]);
  useEffect(() => {
    if (!protectedView) return;
    let idleAt = Date.now() + idle,
      hideAt = Infinity;
    let timer: number;
    function arm() {
      window.clearTimeout(timer);
      const left = Math.min(idleAt, hideAt) - Date.now();
      if (left <= 0) {
        lock();
        return;
      }
      timer = window.setTimeout(arm, left);
    }
    function activity() {
      if (!document.hidden && Date.now() < Math.min(idleAt, hideAt))
        idleAt = Date.now() + idle;
      arm();
    }
    function visibility() {
      if (document.hidden) {
        hideAt = Math.min(hideAt, Date.now() + hiddenLimit);
        document.documentElement.classList.add("vaultHidden");
      } else if (Date.now() < Math.min(idleAt, hideAt)) {
        hideAt = Infinity;
        document.documentElement.classList.remove("vaultHidden");
      }
      arm();
    }
    function leave() {
      lock();
    }
    const inputs = ["keydown", "pointerdown", "wheel", "touchstart", "input"];
    for (const event of inputs)
      document.addEventListener(event, activity, true);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    visibility();
    return () => {
      window.clearTimeout(timer);
      for (const event of inputs)
        document.removeEventListener(event, activity, true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
      document.documentElement.classList.remove("vaultHidden");
    };
  }, [lock, protectedView]);
  if (data === undefined)
    return (
      <main>
        <p>Opening local storage…</p>
      </main>
    );
  if (data === "error")
    return (
      <main>
        <h1>Storage unavailable</h1>
        <p>
          No data cleared. Reopen the app or restore a verified backup in a
          fresh profile.
        </p>
      </main>
    );
  if (data && (!data.protected || store.unlocked))
    return children(data, () => lock(true));
  return (
    <main className="vaultScreen">
      <LockKeyhole size={28} />
      <h1>Vault locked</h1>
      <p>
        Unlock this browser profile to view your journal. Your password stays on
        this device.
      </p>
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const field = e.currentTarget.elements.namedItem(
            "vault",
          ) as HTMLInputElement;
          const password = field.value;
          field.value = "";
          setBusy(true);
          warn("");
          try {
            await store.unlock(password);
            refresh();
          } catch {
            warn("Could not unlock. Check your password and vault.");
            setBusy(false);
          }
        }}
      >
        <label>
          Vault password
          <input
            name="vault"
            autoComplete="off"
            type="password"
            required
            maxLength={512}
            disabled={busy}
          />
        </label>
        <button className="primary wide" disabled={busy}>
          {busy ? "Unlocking…" : "Unlock"}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      <details>
        <summary>Forgot your password?</summary>
        <p>
          There is no password reset. Keep this profile intact. Open a fresh
          browser profile, enable a new vault, then restore an encrypted backup
          using its separate passphrase.
        </p>
      </details>
    </main>
  );
}

export function Protect({
  store,
  rows,
  close,
}: {
  store: Journal;
  rows: Contents["rows"];
  close: () => void;
}) {
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const rotate = store.unlocked;
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    wait(true);
    warn("");
    const fields = new FormData(form);
    const password = String(fields.get("password"));
    try {
      if (password !== fields.get("confirm"))
        throw Error("Vault passwords do not match.");
      if (password.trim().length < 14)
        throw Error("Choose at least 14 characters excluding outer spaces.");
      if (rotate) await store.verifyPassword(String(fields.get("current")));
      if (rows.length) {
        const file = fields.get("backup");
        if (!(file instanceof File) || !file.size || file.size > maxBytes)
          throw Error("Choose your current encrypted backup.");
        const pass = String(fields.get("pass"));
        if (pass === password)
          throw Error(
            "Choose a vault password different from the backup passphrase.",
          );
        const value = await decrypt(await file.text(), pass);
        if (!checkRestore(value.rows, rows, store))
          throw Error("The backup must match all current revisions.");
      }
      if (!form.isConnected) return;
      await store.protect(password, rows);
      channel?.postMessage("lock");
      form.reset();
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error" && !e.message.includes("\n")
          ? e.message
          : "Could not verify or protect this history. Nothing changed.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <form
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <h3>{rotate ? "Change vault password" : "Encrypt this profile"}</h3>
      <p>
        Records and recovery receipts will be encrypted. Locking discards
        drafts. Auto-lock after 5 minutes idle or 30 seconds hidden. No password
        reset.
      </p>
      {rotate && (
        <label>
          Current vault password
          <input type="password" name="current" required autoComplete="off" />
        </label>
      )}
      {!!rows.length && (
        <>
          <p>
            First verify a current encrypted backup. All {rows.length} revisions
            will be encrypted together. Old plaintext on disk or in earlier
            exports cannot be securely erased here.
          </p>
          <label>
            Current encrypted backup
            <input type="file" name="backup" required accept=".dhavin" />
          </label>
          <label>
            Backup passphrase
            <input type="password" name="pass" required autoComplete="off" />
          </label>
        </>
      )}
      <label>
        Vault password
        <input
          type="password"
          name="password"
          required
          minLength={14}
          maxLength={512}
          autoComplete="new-password"
        />
      </label>
      <p className="fine">
        Use at least 14 characters. Keep your password and backup passphrase
        separately.
      </p>
      <label>
        Confirm vault password
        <input
          type="password"
          name="confirm"
          required
          minLength={14}
          maxLength={512}
          autoComplete="new-password"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary wide" disabled={busy}>
        {busy
          ? "Encrypting…"
          : rotate
            ? "Re-encrypt and lock"
            : "Create encrypted vault"}
      </button>
      <button
        type="button"
        className="sub wide"
        disabled={busy}
        onClick={close}
      >
        Back to backups
      </button>
    </form>
  );
}
