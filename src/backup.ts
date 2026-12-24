import { z } from "zod";
import { rowSchema, type Row } from "./records";
import { db, snapshotKey } from "./store";

const format = z.literal("dhavin/1");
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
export const readable = (rows: Row[]) =>
  JSON.stringify(
    { format: "dhavin/1", exported: new Date().toISOString(), rows },
    null,
    2,
  );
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
export async function encrypt(rows: Row[], password: string) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  const data = encoder.encode(readable(rows));
  if (data.length > maxBytes * 0.74)
    throw Error(
      "Backup too large. Keep this database intact. JSON can be inspected but cannot be restored here.",
    );
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    data,
  );
  return JSON.stringify({
    format: "dhavin/1",
    salt: encode(salt),
    iv: encode(iv),
    cipher: encode(new Uint8Array(cipher)),
  });
}
export function validate(value: unknown) {
  const backup = plain.parse(value);
  const ops = new Set<string>();
  const heads = new Map<string, Row>();
  const preceding = new Map<string, Row>();
  for (const r of [...backup.rows].sort((a, b) => a.rev - b.rev)) {
    const last = heads.get(r.id);
    // A first undo hides the original. Later undos must restore the prior payload.
    const undoTarget = preceding.get(r.id) ?? last;
    if (
      (r.source === "Undo" &&
        JSON.stringify(undoTarget?.data) !== JSON.stringify(r.data)) ||
      ops.has(r.op) ||
      r.rev !== (last?.rev ?? 0) + 1 ||
      !!last !== ["Correction", "Undo"].includes(r.source) ||
      (last &&
        (!last.active ||
          last.created !== r.created ||
          last.data.kind !== r.data.kind ||
          last.data.topic !== r.data.topic)) ||
      r.active === (r.source === "Undo" && r.rev === 2)
    )
      throw Error("Broken revision history.");
    if (last) preceding.set(r.id, last);
    heads.set(r.id, r);
    ops.add(r.op);
  }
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
    return validate(JSON.parse(new TextDecoder().decode(raw)));
  } catch {
    throw Error(
      "Could not open this backup. Check the passphrase, file and version.",
    );
  }
}
export function restore(
  backup: ReturnType<typeof validate>,
  expected: string,
  store = db,
) {
  const { rows } = validate(backup);
  return store.transaction("rw", store.revisions, async () => {
    if (snapshotKey(await store.revisions.toArray()) !== expected)
      throw Error("Entries changed during review. Check the backup again.");
    await store.revisions.clear();
    await store.revisions.bulkAdd(rows);
  });
}
