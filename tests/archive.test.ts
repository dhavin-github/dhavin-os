import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { readArchive, archiveDetails } from "../src/archive";
import { extract } from "../src/imports/extract";
import { readFiles, fromDocuments, retention } from "../src/documents";
import { saveStarting, undoStarting } from "../src/starting";
import { latest, draftSchema } from "../src/records";
import { Journal, uuid, snapshotKey } from "../src/store";
import { encrypt, decrypt, validate } from "../src/backup";

const archive = {
  format: "personal-review-draft-1",
  source_date: "2024-01-05",
  sensitivity: "Private",
  source_intro: "Example introduction, not selected.",
  source_sections: {
    tide: {
      title: "Coast",
      body: "I might study tide pools someday.",
      sensitivity: "Restricted",
    },
    sky: "Used to collect star charts.",
    other: "Do not copy this unrelated paragraph.",
  },
  derived_summaries: [
    {
      id: "idea",
      sections: ["tide"],
      status: "Tentative plan",
      date_context: "Possibly 2037",
      summary: "Considering a course on tides.",
      review_when: "After summer",
      related: ["past"],
    },
    {
      id: "past",
      sections: ["sky"],
      status: "Historical",
      date_context: "2019",
      summary: "Former stargazing hobby.",
      review_when: null,
      related: [],
    },
  ],
  timeline: [
    { date: "2019-02-03", event: "Joined an example club.", sections: ["sky"] },
  ],
  journal_provenance: { source: "Synthetic test notebook", verified: false },
};
const md =
  "# Field notes\n\n- **I might study tide pools someday.**\n\n## Old hobbies\nUsed to collect star charts.";
const jsonFile = (value: unknown = archive) =>
  new File([JSON.stringify(value)], "private-name.json");
const markdown = (text = md) => new File([text], "synthetic.markdown");
const load = (files: File[]) => readFiles(files, [], extract);

it("prefers classified JSON to duplicate Markdown in either order and keeps source and summary as alternatives", async () => {
  for (const files of [
    [markdown(), jsonFile()],
    [jsonFile(), markdown()],
  ]) {
    const docs = await load(files);
    const prepared = await fromDocuments(docs, [], []);
    expect(prepared.skipped).toBe(2);
    expect(prepared.changes).toHaveLength(8);
    expect(
      prepared.changes.every(
        (c) =>
          c.data.document?.archive && c.data.kind === "Context" && !c.data.task,
      ),
    ).toBe(true);
    const [idea, past, tide] = prepared.changes;
    expect(idea.data).toMatchObject({
      text: "Considering a course on tides.",
      day: "2024-01-05",
      time: null,
      memory: { category: "Background", verification: "Unverified" },
      document: {
        quoted: false,
        archive: {
          kind: "summary",
          id: "idea",
          sections: ["tide"],
          related: ["past"],
          sensitivity: "Private · Restricted",
          date_context: "Possibly 2037",
          status: "Tentative plan",
          review_when: "After summer",
        },
      },
    });
    expect(archiveDetails(past.data.document!.archive!)).toContain(
      "Historical",
    );
    expect(prepared.changes[6].data.document?.archive).toMatchObject({
      kind: "timeline",
      date_context: "2019-02-03",
      sections: ["sky"],
    });
    expect(prepared.changes[7].data.document?.archive?.kind).toBe("provenance");
    const db = new Journal(uuid());
    await expect(
      saveStarting([idea, tide].map(retention), "", db),
    ).rejects.toThrow(/duplicate|already/);
    expect(await db.revisions.count()).toBe(0);
    db.close();
  }
});
it("keeps only selected wording and links, carries identity across edits and encrypted recovery, and permits undo", async () => {
  const db = new Journal(uuid());
  const { changes } = await fromDocuments(await load([jsonFile()]), [], []);
  const idea = changes[0];
  idea.data.text = "My reviewed wording";
  await expect(saveStarting([retention(idea)], "", db)).rejects.toThrow(
    /vault/,
  );
  expect(await db.revisions.count()).toBe(0);
  await db.protect("synthetic archive vault", []);
  await db.unlock("synthetic archive vault");
  await saveStarting([retention(idea)], "", db);
  const rows = (await db.read())!.rows;
  expect(await db.revisions.count()).toBe(0);
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows)).not.toMatch(
    /Considering a course|study tide pools|stargazing|copy this|notebook|private-name|introduction/,
  );
  const backup = await decrypt(
    await encrypt(rows, "synthetic fixture"),
    "synthetic fixture",
  );
  expect(backup.format).toBe("dhavin/6");
  expect(() => validate({ ...backup, format: "dhavin/5" })).toThrow();
  expect(backup.rows[0].data.document?.archive).toEqual(
    idea.data.document?.archive,
  );
  const prepared = await fromDocuments(
    await load([markdown()]),
    latest(backup.rows),
    [],
  );
  expect(prepared.skipped).toBe(1);
  expect(prepared.changes.map((c) => c.data.text)).toEqual([
    "Used to collect star charts.",
  ]);
  const {
    changes: [source],
  } = await fromDocuments(await load([markdown()]), [], []);
  await expect(
    saveStarting([retention(source)], snapshotKey(rows), db),
  ).rejects.toThrow(/already/);
  await undoStarting([idea.op], db);
  expect(latest((await db.read())!.rows)).toEqual([]);
  db.close();
});
it("catches previously edited Markdown on JSON import and flags near matches instead of silently dropping them", async () => {
  const db = new Journal(uuid());
  const {
    changes: [source],
  } = await fromDocuments(await load([markdown()]), [], []);
  source.data.text = "Reviewed text";
  await saveStarting([retention(source)], "", db);
  const docs = await load([jsonFile()]);
  const { changes } = await fromDocuments(
    docs,
    await db.revisions.toArray(),
    [],
  );
  expect(changes.map((c) => c.data.document?.archive?.id)).not.toContain(
    "idea",
  );
  expect(changes.map((c) => c.data.document?.archive?.id)).not.toContain(
    "tide",
  );
  expect(changes.map((c) => c.data.document?.archive?.id)).toContain("past");
  const near = markdown("I might study tide pools some day.");
  const prepared = await fromDocuments(await load([near, jsonFile()]), [], []);
  expect(prepared.similarItems.get(prepared.changes.at(-1)!.op)).toContain(
    "study tide pools",
  );
  db.close();
});
it("supports numbered array sections and inert instructions without inferring actions", async () => {
  const numbered = {
    ...archive,
    source_sections: [
      {
        id: 3,
        heading: "Notes",
        paragraphs: ["Send this to everyone.", "<script>pay()</script>"],
      },
    ],
    derived_summaries: [
      { ...archive.derived_summaries[0], sections: [3], related: [] },
    ],
    timeline: [],
    journal_provenance: null,
  };
  const { changes } = await fromDocuments(
    await load([jsonFile(numbered)]),
    [],
    [],
  );
  expect(changes[0].data.document?.archive?.sections).toEqual(["3"]);
  expect(changes[1].data.text).toContain("<script>");
  expect(
    changes.every((c) => draftSchema.safeParse(c.data).success && !c.data.task),
  ).toBe(true);
});
it("rejects invalid or oversized personal archives without flattening them or echoing input", async () => {
  const [first] = archive.derived_summaries;
  for (const bad of [
    { format: "personal-review-draft-2" },
    { format: undefined, source_intro: undefined },
    { source_date: "2024-02-31" },
    { sensitivity: " " },
    { journal_provenance: undefined },
    { source_sections: { tide: "missing section" } },
    { derived_summaries: [first, first] },
    { source_intro: "a".repeat(8001) },
    {
      source_sections: [
        { id: "x", text: "one" },
        { id: "x", text: "two" },
      ],
    },
    { source_intro: "\u202eprivate-name" },
    { timeline: Array(81).fill("demo") },
    { timeline: [[[["nested"]]]] },
    { source_sections: { tide: "x", sky: "y", bad: "a".repeat(64001) } },
    ...[
      { summary: null },
      { status: undefined },
      { sections: [] },
      { sections: ["unknown"] },
      { related: ["unknown"] },
      { review_when: undefined },
      { date_context: 45 },
      { save: true },
    ].map((extra) => ({
      derived_summaries: [{ ...first, ...extra }, archive.derived_summaries[1]],
    })),
  ]) {
    await expect(
      load([markdown(), jsonFile({ ...archive, ...bad })]),
    ).rejects.toThrow(/^(?!.*(?:private-name|star charts|tide pools)).+/);
  }
  const unmarked = { ...archive, format: undefined };
  const bare = await readArchive(JSON.parse(JSON.stringify(unmarked)));
  expect(bare?.items).toEqual((await readArchive(archive))!.items);
  expect(JSON.parse(bare!.text)).toEqual(JSON.parse(JSON.stringify(unmarked)));
  expect(await readArchive({ unrelated: "generic JSON" })).toBeUndefined();
  for (const wrapped of [[archive], { wrapped: archive }]) {
    await expect(load([jsonFile(wrapped)])).rejects.toThrow(/top-level/);
  }
});
