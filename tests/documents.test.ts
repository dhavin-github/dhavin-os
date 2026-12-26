import { expect, it } from "vitest";
import { extract } from "../src/imports/extract";
import { readDocxParts } from "../src/imports/docx";
import { docxBytes } from "./documents-fixtures";

function sample(data: BlobPart, suffix: string) {
  return new File([data], "synthetic." + suffix);
}

it("keeps Markdown, links and instructions as literal content and normalizes newlines", async () => {
  const text =
    "Schedule my week\r\n\r\n[X](https://example.invalid)\r\n<script>hello</script>";
  await expect(extract(sample("\ufeff" + text, "Md"))).resolves.toBe(
    text.replaceAll("\r", ""),
  );
  await expect(extract(sample("Walk\n\nRead", "txt"))).resolves.toBe(
    "Walk\n\nRead",
  );
});

it("flattens JSON into reviewable statements without turning data into config", async () => {
  const input =
    '{"class":{"topic":"History"},"foods":["Rice","Bread"],"optIn":false,"__proto__":{"send":true}}';
  await expect(extract(sample(input, "json"))).resolves.toBe(
    "class.topic: History\n\nfoods[0]: Rice\n\nfoods[1]: Bread\n\noptIn: false\n\n__proto__.send: true",
  );
  expect({}).not.toHaveProperty("send");
});

it.each([
  ["exe", "fake"],
  ["md", ""],
  ["json", "private synthetic input"],
  ["json", "null"],
  ["json", "[[]]"],
  ["json", "[".repeat(19) + "1" + "]".repeat(19)],
  ["json", "[1e999]"],
  ["txt", "\0binary"],
  ["txt", "\u202eabc"],
  ["pdf", "Not actually a PDF"],
  ["docx", "Not a ZIP"],
])(
  "rejects invalid %s without echoing contents or names",
  async (ext, data) => {
    await expect(extract(sample(data, ext))).rejects.toThrow(
      /^(?!.*synthetic).+/,
    );
  },
);

it("rejects invalid UTF-8, excessive source or output, with no truncation", async () => {
  await expect(
    extract(sample(new Uint8Array([0xc3]), "txt")),
  ).rejects.toThrow();
  await expect(extract(sample("X".repeat(64001), "txt"))).rejects.toThrow(
    /64,000/,
  );
  await expect(
    extract(sample(new ArrayBuffer(5 * 1024 * 1024 + 1), "pdf")),
  ).rejects.toThrow(/5 MiB/);
});

it("inflates only the two required DOCX parts, never the URL in relationships", async () => {
  const parts = await readDocxParts(await docxBytes("Walk & read"));
  expect(parts.body).toContain("Walk &amp; read");
  expect(JSON.stringify(parts)).not.toContain("example.invalid");
});

it("rejects damaged ZIPs, macro parts, DTDs, processing instructions and oversized decompression", async () => {
  const bytes = await docxBytes();
  await expect(readDocxParts(bytes.slice(0, -12))).rejects.toThrow();
  for (const [path, contents] of [
    ["word/vbaProject.bin", "ignored"],
    ["word/document.xml", "<!DOCTYPE doc SYSTEM 'https://example.invalid'>"],
    ["word/document.xml", "<?xml-stylesheet href='https://example.invalid'?>"],
    ["word/document.xml", "a".repeat(2 * 1024 * 1024 + 1)],
  ]) {
    await expect(
      readDocxParts(await docxBytes("x", { [path]: contents })),
    ).rejects.toThrow();
  }
});
