import { z } from "zod";
import { validateTaskHistory } from "./planner/domain";
import { validateHabits, isJournal } from "./daily";
import { latest, memoryOf, rowSchema, type Row } from "./records";
import { profile, snapshotKey, type Journal } from "./store";

const format = z.enum([
  "dhavin/1",
  "dhavin/2",
  "dhavin/3",
  "dhavin/4",
  "dhavin/5",
  "dhavin/6",
]);
const plain = z.strictObject({
  format,
  exported: z.iso.datetime(),
  rows: z.array(rowSchema).min(1),
});
const sealed = z.strictObject({
  format,
  salt: z.base64().length(24),
  iv: z.base64().length(16),
  cipher: z.base64(),
});
export const maxBytes = 32 * 1024 * 1024;
const extended = (r: Row) =>
  !["Context", "Preference", "Note", "Workout", "Reflection"].includes(
    r.data.kind,
  ) || !!r.data.journal;
const snapshot = (rows: Row[]) => ({
  format: rows.some((r) => r.data.document?.archive)
    ? "dhavin/6"
    : rows.some((r) => r.data.kind === "Conversation")
      ? "dhavin/5"
      : rows.some(extended)
        ? "dhavin/4"
        : rows.some((r) => r.data.document)
          ? "dhavin/3"
          : rows.some((r) => r.data.memory)
            ? "dhavin/2"
            : "dhavin/1",
  exported: new Date().toISOString(),
  rows,
});
export const readable = (rows: Row[]) =>
  JSON.stringify(snapshot(rows), null, 2);
const encode = (data: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < data.length; i += 8192)
    binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(binary);
};
const decode = (data: string) =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const encoder = new TextEncoder();
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function encrypt(
  rows: Row[],
  password: string,
  protectedProfile = false,
) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  const value = snapshot(rows);
  if (protectedProfile) value.format = "dhavin/6";
  let data: Uint8Array<ArrayBuffer>;
  try {
    // Use the reader's contract before offering a recovery file.
    data = encoder.encode(JSON.stringify(validate(value)));
  } catch {
    throw Error(
      "Cannot back up invalid or empty history. Keep the local records intact.",
    );
  }
  // AES-GCM adds a 16-byte tag; the envelope expands the result to base64.
  const overhead =
    JSON.stringify({ format: value.format, salt: "", iv: "", cipher: "" })
      .length +
    24 +
    16;
  if (overhead + 4 * Math.ceil((data.length + 16) / 3) > maxBytes)
    throw Error(
      "Backup too large. Keep this database intact. JSON can be inspected but cannot be restored here.",
    );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    data,
  );
  return JSON.stringify({
    format: value.format,
    salt: encode(salt),
    iv: encode(iv),
    cipher: encode(new Uint8Array(cipher)),
  });
}
export function validate(value: unknown) {
  const backup = plain.parse(value);
  if (backup.format === "dhavin/1" && backup.rows.some((r) => r.data.memory))
    throw Error("Memory metadata requires a version 2 backup.");
  if (
    backup.format !== "dhavin/6" &&
    backup.rows.some((r) => r.data.document?.archive)
  )
    throw Error("Archive references require version 6.");
  if (
    !["dhavin/5", "dhavin/6"].includes(backup.format) &&
    backup.rows.some((r) => r.data.kind === "Conversation")
  )
    throw Error("Saved exchanges require version 5.");
  if (
    !["dhavin/4", "dhavin/5", "dhavin/6"].includes(backup.format) &&
    backup.rows.some(extended)
  )
    throw Error("Daily records require version 4.");
  if (
    !["dhavin/3", "dhavin/4", "dhavin/5", "dhavin/6"].includes(backup.format) &&
    backup.rows.some((r) => r.data.document)
  )
    throw Error("Document references require version 3.");
  // References pin exact journal revisions, even after later corrections or undo.
  const evidence = new Set(
    backup.rows.filter((r) => r.active && isJournal(r.data)).map((r) => r.op),
  );
  const ops = new Set<string>();
  const heads = new Map<string, Row>();
  const preceding = new Map<string, Row>();
  for (const r of [...backup.rows].sort((a, b) => a.rev - b.rev)) {
    const last = heads.get(r.id);
    // A first undo hides the original. Later undos must restore the prior payload.
    const undoTarget = preceding.get(r.id) ?? last;
    if (
      r.data.memory?.evidence.some((op) => !evidence.has(op)) ||
      (r.source === "Undo" &&
        JSON.stringify(undoTarget?.data) !== JSON.stringify(r.data)) ||
      ops.has(r.op) ||
      r.rev !== (last?.rev ?? 0) + 1 ||
      !!last !== ["Correction", "Undo"].includes(r.source) ||
      (last &&
        (!last.active ||
          last.created !== r.created ||
          JSON.stringify(last.data.document) !==
            JSON.stringify(r.data.document) ||
          last.data.kind !== r.data.kind ||
          last.data.task?.proposal !== r.data.task?.proposal ||
          last.data.completion !== r.data.completion ||
          memoryOf(last.data).category !== memoryOf(r.data).category ||
          last.data.topic !== r.data.topic)) ||
      r.active === (r.source === "Undo" && r.rev === 2)
    )
      throw Error("Broken revision history.");
    if (last) preceding.set(r.id, last);
    heads.set(r.id, r);
    ops.add(r.op);
  }
  const active = latest(backup.rows);
  validateTaskHistory(active);
  validateHabits(active);
  const habits = new Set(
    backup.rows.filter((r) => r.data.habit).map((r) => r.id),
  );
  if (
    backup.rows.some((r) => r.data.completion && !habits.has(r.data.completion))
  )
    throw Error("Missing habit.");
  return backup;
}
export async function decrypt(file: string, password: string) {
  try {
    if (file.length > maxBytes) throw Error();
    const envelope = sealed.parse(JSON.parse(file));
    const salt = decode(envelope.salt);
    if (salt.length !== 16) throw Error();
    const key = await derive(password, salt);
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(envelope.iv) },
      key,
      decode(envelope.cipher),
    );
    const value = validate(JSON.parse(new TextDecoder().decode(raw)));
    if (value.format !== envelope.format) throw Error();
    return value;
  } catch {
    throw Error(
      "Could not open this backup. Check the passphrase, file and version.",
    );
  }
}
// Legacy dhavin/1 files include the complete history, including undone samples.
// Never rely on the current URL or just the active entries for isolation.
export function checkRestore(rows: Row[], current: Row[], store: Journal) {
  if (store.demo !== rows.some((row) => row.source === "Sample"))
    throw Error(
      "This backup belongs to the other profile. Switch profiles first.",
    );
  const local = new Map(current.map((row) => [row.op, row]));
  let shared = 0;
  for (const row of rows) {
    const prior = local.get(row.op);
    if (!prior) continue;
    // Operation IDs identify immutable revisions, including for stale-review checks.
    if (JSON.stringify(rowSchema.parse(prior)) !== JSON.stringify(row))
      throw Error(
        "A revision conflicts with local history. No records were replaced.",
      );
    shared++;
  }
  return shared === current.length && shared === rows.length;
}

export async function recordBackupRequest(store: Journal, rows: Row[]) {
  const requested = new Date().toISOString();
  await store.atomic((state) => {
    if (!checkRestore(rows, state.rows, store))
      throw Error("Records changed during download. Request a fresh backup.");
    state.receipt = {
      key: "lastBackup",
      requested,
      revisions: rows.length,
    };
  });
}

export async function restore(
  backup: ReturnType<typeof validate>,
  expected: string,
  store = profile,
) {
  const { rows } = validate(backup);
  if (backup.format === "dhavin/6" && !store.unlocked)
    throw Error("Enable an encrypted vault first.");
  return store.atomic((state) => {
    const current = state.rows;
    if (snapshotKey(current) !== expected)
      throw Error("Entries changed during review. Check the backup again.");
    if (checkRestore(rows, current, store)) return;
    state.replace = true;
    state.rows = rows;
    state.receipt = undefined;
  });
}
