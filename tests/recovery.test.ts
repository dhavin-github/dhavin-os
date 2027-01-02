import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, expect, it } from "vitest";
import { latest, type Row } from "../src/records";
import {
  Journal,
  demoStore,
  profile,
  snapshotKey,
  startDemo,
  uuid,
  write,
} from "../src/store";
import {
  checkRestore,
  decrypt,
  encrypt,
  readable,
  recordBackupRequest,
  restore,
  validate,
} from "../src/backup";

const pass = "synthetic passphrase";
const note = (text: string) => ({
  source: "Manual" as const,
  op: uuid(),
  original: text,
  data: {
    kind: "Note" as const,
    text,
    day: "2025-02-26",
    time: null,
    topic: "",
  },
});
const backup = (rows: Row[]) => validate(JSON.parse(readable(rows)));

afterEach(async () => {
  await profile.delete();
  await demoStore.delete();
  await profile.open();
  await demoStore.open();
});

it("upgrades a populated v1 store without rewriting history, then reopens and restores it", async () => {
  const original = note("First version");
  const first = await write(original);
  const edit = await write({
    ...note("Corrected"),
    source: "Correction",
    previous: first,
  });
  await write({ ...note("Undo"), source: "Undo", previous: edit });
  const hidden = await write(note("Withdrawn"));
  await write({ ...note("Undo"), source: "Undo", previous: hidden });
  await write({
    ...note("River"),
    source: "Setup",
    data: { ...note("River").data, kind: "Context", topic: "Preferred name" },
  });
  const rows = await profile.revisions.toArray();
  const file = await encrypt(rows, pass);
  const name = "synthetic-" + uuid();
  const legacy = new Dexie(name);
  legacy.version(1).stores({ revisions: "op,&[id+rev],id" });
  await legacy.table("revisions").bulkAdd(rows);
  legacy.close();
  const upgraded = new Journal(name);
  try {
    await upgraded.open();
    expect(upgraded.verno).toBe(3);
    expect(await upgraded.vault.count()).toBe(0);
    expect(await upgraded.recovery.count()).toBe(0);
    expect(await upgraded.revisions.toArray()).toEqual(rows);
    expect(await write(original, upgraded)).toEqual(first);
    await recordBackupRequest(upgraded, rows);
    upgraded.close();
    await upgraded.open();
    expect(await upgraded.recovery.get("lastBackup")).toMatchObject({
      revisions: rows.length,
    });
    await write(note("After upgrade"), upgraded);
    await restore(
      await decrypt(file, pass),
      snapshotKey(await upgraded.revisions.toArray()),
      upgraded,
    );
    expect(await upgraded.recovery.count()).toBe(0);
    expect(await upgraded.revisions.toArray()).toEqual(rows);
    expect(latest(rows)).toHaveLength(2);
    expect(await write(original, upgraded)).toEqual(first);
    expect(await upgraded.revisions.count()).toBe(rows.length);
  } finally {
    await upgraded.delete();
  }
});

it("rejects sample writes, seeding and both directions of cross-profile restore below the UI", async () => {
  await expect(startDemo(profile)).rejects.toThrow(/demo/);
  const sample = { ...note("Sample"), source: "Sample" as const };
  await expect(write(sample, profile)).rejects.toThrow(/demo/);
  const previous = await write(sample, demoStore);
  await write({ ...note("Undo"), source: "Undo", previous }, demoStore);
  const demo = await demoStore.revisions.toArray();
  expect(latest(demo)).toEqual([]);
  const personal = [await write(note("Personal"))];
  await expect(
    restore(backup(demo), snapshotKey(personal), profile),
  ).rejects.toThrow(/other profile/);
  await expect(
    restore(backup(personal), snapshotKey(demo), demoStore),
  ).rejects.toThrow(/other profile/);
  expect(await profile.revisions.toArray()).toEqual(personal);
  expect(await demoStore.revisions.toArray()).toEqual(demo);
});

it("rejects broken histories before encryption and conflicts before replacement", async () => {
  const first = await write(note("Original"));
  await expect(encrypt([], pass)).rejects.toThrow(/invalid or empty/);
  await expect(encrypt([first, first], pass)).rejects.toThrow(
    /invalid or empty/,
  );
  const changed = { ...first, data: note("Changed").data };
  await expect(restore(backup([changed]), first.op)).rejects.toThrow(
    /conflicts/,
  );
  expect(await profile.revisions.toArray()).toEqual([first]);
});

it("compares complete history independent of order and rejects stale download receipts", async () => {
  const first = await write(note("First"));
  const other = await write(note("Other"));
  const rows = [first, other];
  expect(checkRestore(rows, [other, first], profile)).toBe(true);
  expect(checkRestore([first], rows, profile)).toBe(false);
  await expect(recordBackupRequest(profile, [first])).rejects.toThrow(
    /changed/,
  );
  expect(await profile.recovery.count()).toBe(0);
  await recordBackupRequest(profile, rows);
  await restore(backup(rows), snapshotKey(rows));
  expect(await profile.recovery.count()).toBe(1);
  expect(await demoStore.recovery.count()).toBe(0);
});

it("refuses a corrupted encrypted file even when the envelope is intact", async () => {
  const file = JSON.parse(
    await encrypt([await write(note("Non-ASCII · उदाहरण"))], pass),
  );
  file.cipher = (file.cipher[0] === "A" ? "B" : "A") + file.cipher.slice(1);
  await expect(decrypt(JSON.stringify(file), pass)).rejects.toThrow(
    /Could not open/,
  );
});
