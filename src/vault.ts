import { z } from "zod";
import { rowSchema, type Row } from "./records";
import { validate, maxBytes } from "./backup";

// One authenticated snapshot: no plaintext indexes, counts, topics, sources or receipts.
// Transactions compare the vault identity and epoch before committing.
const record = z.strictObject({
  key: z.literal("live"),
  format: z.literal("dhavin-live/1"),
  epoch: z.uuid(),
  salt: z.instanceof(Uint8Array).refine((x) => x.length === 16),
  iv: z.instanceof(Uint8Array).refine((x) => x.length === 12),
  cipher: z
    .instanceof(ArrayBuffer)
    .refine((x) => x.byteLength >= 16 && x.byteLength <= maxBytes),
});
const payload = z.strictObject({
  rows: z.array(rowSchema),
  receipt: z
    .strictObject({
      key: z.literal("lastBackup"),
      requested: z.iso.datetime(),
      revisions: z.int().positive(),
    })
    .optional(),
});
export type VaultRecord = z.infer<typeof record>;
export type Contents = z.infer<typeof payload>;
export type Session = { key: CryptoKey; epoch: string };
const encoder = new TextEncoder();
const aad = encoder.encode("Dhavin OS / personal profile / live / 1");
export async function passwordKey(password: string, salt: Uint8Array) {
  if (
    password.length < 14 ||
    password.length > 512 ||
    password.trim().length < 14
  )
    throw Error("Use a longer vault password.");
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: new Uint8Array(salt),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function checked(data: Contents) {
  const value = payload.parse(data);
  if (value.rows.length) {
    if (value.rows.some((row) => row.source === "Sample"))
      throw Error("Demo data cannot enter a vault.");
    // Validate history and references as strictly as a restore, without retaining an export.
    validate({
      format: "dhavin/6",
      exported: new Date().toISOString(),
      rows: value.rows,
    });
  }
  return value;
}
export async function seal(
  data: Contents,
  key: CryptoKey,
  salt: Uint8Array,
  epoch: string,
): Promise<VaultRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = encoder.encode(JSON.stringify(checked(data)));
  // Leave room for base64 and backup headers; never silently exceed recovery capacity.
  if (bytes.byteLength + 1024 > Math.floor((maxBytes * 3) / 4))
    throw Error("Vault near backup limit. No changes saved.");
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    bytes,
  );
  return {
    key: "live",
    format: "dhavin-live/1",
    epoch,
    iv,
    salt: new Uint8Array(salt),
    cipher,
  };
}
export async function unseal(
  raw: VaultRecord,
  key: CryptoKey,
): Promise<Contents> {
  try {
    const box = record.parse(raw);
    const bytes = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(box.iv), additionalData: aad },
      key,
      box.cipher,
    );
    return checked(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
  } catch {
    throw Error(
      "Could not unlock. Check your password or restore a verified backup in a fresh profile.",
    );
  }
}
export async function prepareVault(
  rows: Row[],
  password: string,
  receipt?: Contents["receipt"],
) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await passwordKey(password, salt);
  const box = await seal({ rows, receipt }, key, salt, crypto.randomUUID());
  const verified = await unseal(box, key);
  if (
    JSON.stringify(verified.receipt) !== JSON.stringify(receipt) ||
    JSON.stringify(verified.rows) !==
      JSON.stringify(rows.map((r) => rowSchema.parse(r)))
  )
    throw Error("Migration verification failed.");
  return box;
}
