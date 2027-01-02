import "fake-indexeddb/auto";
import { afterEach, it, expect } from "vitest";
import { Journal, write, uuid, snapshotKey } from "../src/store";
import { encrypt, decrypt, restore, recordBackupRequest } from "../src/backup";
import { saveStarting, undoStarting } from "../src/starting";
import { latest, type Row } from "../src/records";
import { passwordKey } from "../src/vault";
const db = new Journal("synthetic-vault-" + uuid());
const second = new Journal(db.name);
const password = "test vault phrase no. 1";
const backupPass = "independent file phrase";
const marker = "Canary-only-PINE-13377";
const note = (text = marker) => ({
  op: uuid(),
  source: "Manual" as const,
  original: text,
  data: {
    day: "2025-10-01",
    time: null,
    topic: "",
    kind: "Note" as const,
    text,
  },
});
async function rows() {
  const state = await db.read();
  if (!state) throw Error("locked");
  return state.rows;
}
afterEach(async () => {
  db.forget();
  second.forget();
  second.close();
  await db.delete();
  await db.open();
});
it("moves revisions into authenticated storage, drops keys on lock, prevents stale reads and writes", async () => {
  const first = await write(note(), db);
  const edit = await write(
    { ...note("Corrected canary"), previous: first, source: "Correction" },
    db,
  );
  const before = await rows();
  await recordBackupRequest(db, before);
  await db.protect(password, before);
  expect(await db.read()).toBeNull();
  expect(await db.revisions.count()).toBe(0);
  expect(await db.recovery.count()).toBe(0);
  const box = await db.vault.get("live");
  expect(box).toBeDefined();
  expect(Object.keys(box!).sort()).toEqual([
    "cipher",
    "epoch",
    "format",
    "iv",
    "key",
    "salt",
  ]);
  expect(new TextDecoder().decode(box!.cipher)).not.toContain(marker);
  expect((await passwordKey(password, box!.salt)).extractable).toBe(false);
  await expect(write(note(), db)).rejects.toThrow(/Unlock/);
  await expect(db.unlock(password + "wrong")).rejects.toThrow(/unlock/);
  await db.unlock(password);
  expect(await rows()).toEqual(before);
  await second.open();
  expect(await second.read()).toBeNull();
  await second.unlock(password);
  await write(
    { ...note("Third version"), source: "Correction", previous: edit },
    db,
  );
  await expect(
    write(
      { ...note("Old version"), source: "Correction", previous: edit },
      second,
    ),
  ).rejects.toThrow(/changed/);
  expect((await db.vault.get("live"))!.iv).not.toEqual(box!.iv);
  await db.lockAll();
  expect(await second.read()).toBeNull();
  await expect(write(note(), second)).rejects.toThrow(/Unlock/);
  expect(await db.read()).toBeNull();
});
it("does not migrate stale history or lose plaintext if a transaction aborts", async () => {
  const first = await write(note(), db);
  await write(note("concurrent"), db);
  await expect(db.protect(password, [first])).rejects.toThrow(/changed/);
  const before = await rows();
  const fail = () => {
    throw Error("simulated abort");
  };
  db.revisions.hook("deleting", fail);
  await expect(db.protect(password, before)).rejects.toThrow(/simulated abort/);
  db.revisions.hook("deleting").unsubscribe(fail);
  expect(await db.vault.count()).toBe(0);
  expect(await rows()).toEqual(before);
});
it("rejects damaged ciphertext and does not expose history via the unprotected path", async () => {
  const store = new Journal(uuid());
  try {
    await store.protect(password, []);
    await store.unlock(password);
    await write(note(), store);
    store.forget();
    const box = (await store.vault.get("live"))!;
    new Uint8Array(box.cipher)[0] ^= 1;
    await store.vault.put(box);
    await expect(store.unlock(password)).rejects.toThrow(/unlock/);
    expect(await store.read()).toBeNull();
    await expect(write(note(), store)).rejects.toThrow(/Unlock/);
  } finally {
    await store.delete();
  }
});
it("supports encrypted batches, undo, rotation and verified recovery without plaintext writes", async () => {
  await db.protect(password, []);
  await db.unlock(password);
  const batch = [note("one"), note("two")].map((n) => ({
    ...n,
    source: "Setup" as const,
  }));
  await saveStarting(batch, "", db);
  await saveStarting(batch, "", db);
  await undoStarting(
    batch.map((n) => n.op),
    db,
  );
  const before: Row[] = await rows();
  expect(before).toHaveLength(4);
  expect(latest(before)).toHaveLength(0);
  const encrypted = await encrypt(before, backupPass, true);
  await recordBackupRequest(db, before);
  expect((await db.read())?.receipt?.revisions).toBe(4);
  expect(await db.recovery.count()).toBe(0);
  await db.protect(password + " different", before);
  await expect(db.unlock(password)).rejects.toThrow(/unlock/);
  await db.unlock(password + " different");
  expect(await rows()).toEqual(before);
  const file = await decrypt(encrypted, backupPass);
  expect(file.format).toBe("dhavin/6");
  const target = new Journal(uuid());
  try {
    await expect(restore(file, "", target)).rejects.toThrow(/vault/);
    await target.protect("fresh target password", []);
    await target.unlock("fresh target password");
    await restore(file, "", target);
    expect((await target.read())?.rows).toEqual(before);
    expect(await target.revisions.count()).toBe(0);
    const expected = snapshotKey(before);
    await write(note(), target);
    await expect(restore(file, expected, target)).rejects.toThrow(/changed/);
  } finally {
    await target.delete();
  }
});
