import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { readFiles, retention, fromDocuments } from "../src/documents";
import { Journal, uuid, write } from "../src/store";
import { saveStarting, undoStarting } from "../src/starting";
import { encrypt, decrypt, validate } from "../src/backup";
import { latest } from "../src/records";
it("keeps only approved wording and detects a renamed duplicate through correction and restore", async () => {
  const db = new Journal(uuid());
  const docs = await readFiles(
    [new File(["private example"], "sample.txt")],
    [],
    async () => "Original phrase\n\nPay the invoice",
  );
  const { changes } = await fromDocuments(docs, [], []);
  changes[0].data.text = "Reworded";
  const item = retention(changes[0]);
  await saveStarting([item], "", db);
  const saved = await db.revisions.toArray();
  expect(JSON.stringify(saved)).not.toMatch(
    /Original phrase|Pay the invoice|sample.txt/,
  );
  expect(saved[0].data.document?.edited).toBe(true);
  const file = await decrypt(
    await encrypt(saved, "a sample phrase"),
    "a sample phrase",
  );
  expect(file.format).toBe("dhavin/3");
  expect(() => validate({ ...file, format: "dhavin/2" })).toThrow();
  const edited = await write(
    {
      previous: saved[0],
      source: "Correction",
      data: { ...saved[0].data, text: "New wording" },
      original: "New wording",
      op: uuid(),
    },
    db,
  );
  expect((await fromDocuments(docs, [edited], [])).skipped).toBe(1);
  await expect(undoStarting([item.op], db)).rejects.toThrow();
  expect(latest(await db.revisions.toArray())).toEqual([edited]);
});
it("caps sources before running the extractor and rejects oversized text", async () => {
  const f = new File(["a"], "sample.md");
  await expect(
    readFiles(Array(9).fill(f), [], async () => {
      throw Error("invoked");
    }),
  ).rejects.toThrow(/eight/);
  await expect(
    readFiles([f], [], async () => "a".repeat(64001)),
  ).rejects.toThrow(/64,000/);
});
