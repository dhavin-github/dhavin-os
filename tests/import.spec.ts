import { test, expect, type Page } from "@playwright/test";
import { docxBytes, pdfBytes } from "./documents-fixtures";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const file = (name: string, body: string | Uint8Array) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: typeof body === "string" ? Buffer.from(body) : Buffer.from(body),
});
test("offline local extraction previews five formats, keeps only accepted wording, detects reimport and supports pause", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== "127.0.0.1")
      external.push(r.url());
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await button(page, "Set up memory").click();
  const picker = page.getByLabel("Choose documents");
  const txt = file("sample.txt", "A long beach walk");
  await picker.setInputFiles([
    txt,
    file("source.md", "[Pay now](https://example.invalid)"),
    file("data.json", '{"course":"Botany"}'),
    file("trip.pdf", pdfBytes()),
    file("bird.docx", await docxBytes()),
  ]);
  await expect(page.locator(".documents .content")).toHaveCount(5);
  await expect(page.locator(".documents")).toContainText(
    "Watch birds by the lake",
  );
  await expect(page.locator(".documents")).toContainText("Read on the train");
  await expect(page.locator(".documents")).toContainText("course: Botany");
  await expect(page.locator(".documents a")).toHaveCount(0);
  await button(page, "Pause until reload").click();
  await button(page, "Resume onboarding").click();
  await button(page, "Review entries").click();
  await expect(page.locator(".proposal")).toHaveCount(5);
  await expect(button(page, "Save 0 entries")).toBeDisabled();
  const first = page.locator(".proposal").first();
  await first.getByRole("checkbox").check();
  await first.getByRole("button", { name: "Edit details" }).click();
  await first.getByLabel("Details").fill("Coastal walking");
  await button(page, "Save 1 entry").click();
  await expect(page.locator(".memoryEntries .entry")).toHaveCount(1);
  await page.locator(".entry").click();
  await page.locator("summary").click();
  await expect(page.getByRole("dialog")).toContainText("Edited interpretation");
  await expect(page.getByRole("dialog")).not.toContainText("A long beach walk");
  await button(page, "Close").click();
  await button(page, "Add context").click();
  await picker.setInputFiles(txt);
  await expect(page.locator(".documents .content")).toHaveCount(1);
  await button(page, "Review entries").click();
  await expect(page.getByRole("alert")).toContainText("duplicates");
  await button(page, "Close").click();
  await button(page, "Undo starting entries").click();
  await expect(page.getByRole("status")).toHaveText("Starting entries undone");
  expect(external).toEqual([]);
});
test("a replaced file cannot inherit consent from an earlier passage", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  const choose = async (name: string) => {
    await page
      .getByLabel("Choose documents")
      .setInputFiles(file(name, "Cycling"));
    await expect(page.locator(".documents .content")).toHaveCount(1);
    await button(page, "Review entries").click();
  };
  await choose("first.txt");
  await page.getByRole("checkbox", { name: /Background notes/ }).check();
  await page.getByRole("checkbox", { name: /Also retain/ }).check();
  await button(page, "Edit").click();
  await button(page, "Remove file 1").click();
  await choose("second.txt");
  await expect(button(page, "Save 0 entries")).toBeDisabled();
  await page.getByRole("checkbox", { name: /Background notes/ }).check();
  await expect(
    page.getByRole("checkbox", { name: /Also retain/ }),
  ).not.toBeChecked();
});
test("a malformed drop cannot save partial content or execute markup", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  const transfer = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File(["<script>throw Error()</script>"], "safe.md"));
    d.items.add(new File(["{"], "bad.json"));
    return d;
  });
  await page
    .locator(".documents")
    .dispatchEvent("drop", { dataTransfer: transfer });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".documents .content")).toHaveCount(0);
  await page
    .getByLabel("Choose documents")
    .setInputFiles(
      file(
        "bad.docx",
        await docxBytes("x", { "word/document.xml": "<not-xml>" }),
      ),
    );
  await expect(page.locator(".documents [role=alert]")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(0);
});
