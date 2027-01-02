import { expect, test, type Page } from "@playwright/test";

// These two files are generated in memory and never loaded from a user folder.
const source = "I might visit a synthetic observatory someday.";
const markdown = {
  name: "field-notes.md",
  mimeType: "text/markdown",
  buffer: Buffer.from("# Sky\n\n- **" + source + "**"),
};
const archive = {
  name: "synthetic.json",
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify({
      format: "personal-review-draft-1",
      source_date: "2024-01-05",
      sensitivity: "Restricted",
      source_intro: "Keep this introduction out of history.",
      source_sections: { sky: source },
      derived_summaries: [
        {
          id: "future",
          sections: ["sky"],
          status: "Tentative",
          date_context: "Maybe 2037",
          summary: "Consider an observatory visit.",
          review_when: "Next summer",
          related: [],
        },
      ],
      timeline: [],
      journal_provenance: "Synthetic notebook.",
    }),
  ),
};
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const password = "synthetic test vault 3021";
async function prepare(page: Page) {
  await button(page, "Set up memory").click();
  await page.getByLabel("Choose documents").setInputFiles([markdown, archive]);
  await expect(page.locator(".documents")).toContainText(
    "personal-review-draft-1",
  );
  await button(page, "Review entries").click();
  await expect(page.locator(".proposal")).toHaveCount(4);
  await expect(button(page, "Save 0 entries")).toBeDisabled();
  const first = page
    .locator(".proposal")
    .filter({ hasText: "Consider an observatory visit." });
  await expect(first).toContainText("Tentative");
  await expect(first).toContainText("Restricted");
  await first.getByRole("checkbox").check();
  return first;
}

test("personal archive can be reviewed but not saved without vault protection", async ({
  page,
}) => {
  await page.goto("/");
  await prepare(page);
  await expect(page.getByRole("alert")).toContainText("Enable vault");
  await expect(button(page, "Save 1 entry")).toBeDisabled();
  await button(page, "Close").click();
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(0);
});

test("vault review imports one classified memory and blocks both source overlap and Markdown reimport", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Data and privacy settings").click();
  await button(page, "Enable vault").click();
  await page.getByLabel("Vault password", { exact: true }).fill(password);
  await page
    .getByLabel("Confirm vault password", { exact: true })
    .fill(password);
  await button(page, "Create encrypted vault").click();
  await expect(button(page, "Unlock")).toBeVisible();
  await page.getByLabel("Vault password", { exact: true }).fill(password);
  await button(page, "Unlock").click();
  const first = await prepare(page);
  const original = page
    .locator(".proposal")
    .filter({ hasText: source })
    .getByRole("checkbox")
    .first();
  await original.check();
  await expect(button(page, "Save 2 entries")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("matching source");
  await original.uncheck();
  await first.getByRole("button", { name: "Edit details" }).click();
  await first.getByLabel("Details").fill("Reviewed example only");
  await button(page, "Save 1 entry").click();
  const saved = page.locator(".memoryEntries .entry");
  await expect(saved).toHaveCount(1);
  await saved.click();
  await page.getByText("Source and revisions", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Tentative");
  await expect(dialog).toContainText("Restricted");
  await expect(dialog).toContainText("Maybe 2037");
  await expect(dialog).not.toContainText(source);
  await expect(dialog).not.toContainText("Consider an observatory visit.");
  await button(page, "Close").click();
  await button(page, "Add context").click();
  await page.getByLabel("Choose documents").setInputFiles(markdown);
  await expect(page.locator(".documents .content")).toHaveCount(1);
  await button(page, "Review entries").click();
  await expect(page.getByRole("alert")).toContainText("duplicates");
});
