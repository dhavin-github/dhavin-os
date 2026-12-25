import { expect, test, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const memory = (page: Page, text: string) =>
  page.locator(".memoryEntries .entry").filter({ hasText: text });

async function capture(page: Page, value: string) {
  const input = page.getByLabel("Capture an entry");
  await input.fill(value);
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(page.getByRole("status")).toContainText("Saved ·");
}

test("a new preference report on Today cannot discard an unrelated composer draft", async ({
  page,
}) => {
  await page.goto("/");
  await capture(page, "I prefer morning workouts");
  const composer = page.getByLabel("Capture an entry");
  await composer.fill("Unsaved, unrelated note");
  await page.locator(".entry").click();
  await button(page, "Add a new report").click();
  await dialog(page).getByLabel("Preference", { exact: true }).fill("evening");
  await button(page, "Save entry").click();
  await button(page, "Save both reports").click();
  await expect(page.locator(".entry")).toHaveCount(2);
  await expect(composer).toHaveValue("Unsaved, unrelated note");
  await button(page, "Memory").click();
  await expect(memory(page, "morning")).toContainText("Previous");
  await expect(memory(page, "evening")).toContainText("Current");
});

test("undo withdraws just the saved onboarding batch and keeps its revisions", async ({
  page,
}) => {
  await page.goto("/");
  await capture(page, "Note: A previous entry");
  await button(page, "Set up memory").click();
  await page.getByLabel("Preferred name").fill("River");
  await page.getByLabel("Current focus").fill("Fieldwork");
  await page.getByLabel("Background notes").fill("Excluded draft");
  await button(page, "Review entries").click();
  await page.getByRole("checkbox", { name: /Excluded draft/ }).uncheck();
  await button(page, "Save 2 entries").click();
  await expect(page.getByRole("status")).toHaveText("Starting entries saved");
  await expect(memory(page, "Fieldwork")).toBeVisible();
  await button(page, "Undo starting entries").click();
  await expect(page.getByRole("status")).toHaveText("Starting entries undone");
  await page.reload();
  await expect(button(page, "Set up memory")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText(
    "River",
  );
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry")).toContainText("A previous entry");
  await button(page, "Data and privacy settings").click();
  await expect(dialog(page)).toContainText("5 revisions");
});

test("an open onboarding prompt survives a matching report from another tab", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  await page.getByLabel("Current focus").fill("Sketching");
  const other = await context.newPage();
  await other.goto("/");
  await button(other, "Set up memory").click();
  await other.getByLabel("Current focus").fill("Photography");
  await button(other, "Review entries").click();
  await button(other, "Save 1 entry").click();
  await expect(memory(other, "Photography")).toBeVisible();
  await expect(page.locator(".startCard")).toHaveCount(0);
  await expect(page.getByLabel("Current focus")).toHaveValue("Sketching");
  await button(page, "Review entries").click();
  await expect(dialog(page)).toContainText("Photography");
  await button(page, "Save 1 entry").click();
  await expect(page.getByRole("alert")).toContainText("keep both");
  await page.getByRole("checkbox", { name: /Keep both reports/ }).check();
  await button(page, "Save 1 entry").click();
  await expect(memory(page, "Sketching")).toBeVisible();
  await expect(memory(page, "Photography")).toBeVisible();
});

test("review edits keep the input and event date, skip private drafts and work offline at 320px", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await button(page, "Set up memory").press("Enter");
  await page
    .getByLabel("Background notes")
    .fill("Email the study group tomorrow\n\nExcluded example");
  await page.getByText("More prompts").press("Enter");
  await page.getByLabel("Important person").fill("River, a study partner");
  await button(page, "Review entries").press("Enter");
  await page.getByRole("checkbox", { name: /Excluded example/ }).uncheck();
  const item = page
    .locator(".proposal")
    .filter({ hasText: "Email the study group" });
  await item.getByRole("button", { name: "Edit details" }).press("Enter");
  await item.getByLabel("Category").selectOption("Learning");
  await item.getByLabel("Topic").fill("Field course");
  await item.getByLabel("Details").fill("Field identification workshops");
  await item.getByLabel("Date", { exact: true }).fill("2024-02-29");
  await item.getByLabel("Verification").selectOption("Confirmed");
  expect(
    await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await button(page, "Edit").click();
  await button(page, "Review entries").click();
  await expect(
    page.getByRole("checkbox", { name: /Field course/ }),
  ).toBeChecked();
  await button(page, "Save 2 entries").click();
  await expect(page.getByRole("status")).toHaveText("Starting entries saved");
  await button(page, "Dismiss").click();
  await expect(page.locator(".memoryEntries .entry")).toHaveCount(2);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".entry")).toHaveCount(0);
  await button(page, "Memory").press("Enter");
  await page.getByLabel("Memory category").selectOption("Learning");
  await page.getByLabel("Verification status").selectOption("Confirmed");
  await page.getByLabel("Search memories").fill("identification");
  const row = memory(page, "Field course");
  await expect(row).toContainText("29 Feb 2024");
  await row.press("Enter");
  await expect(dialog(page)).toContainText("Confirmed by you");
  await expect(dialog(page)).toContainText("Created");
  await page.locator("summary").press("Enter");
  await expect(
    page.getByText("Input · Email the study group tomorrow"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(2);
  await expect(page.getByText("Excluded example")).toHaveCount(0);
});

test("an observation needs evidence and retains the original journal revision after correction and encrypted recovery", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await capture(page, "Reflection: Walked before studying");
  await button(page, "Memory").click();
  await button(page, "Add memory").click();
  await dialog(page).getByLabel("Category").selectOption("Observation");
  await dialog(page).getByLabel("Topic").fill("Study routine");
  await dialog(page).getByLabel("Details").fill("A walk may help me focus");
  await expect(button(page, "Save entry")).toBeDisabled();
  await dialog(page).getByLabel("Link evidence").selectOption({ index: 1 });
  await button(page, "Save entry").click();
  await expect(memory(page, "Study routine")).toContainText("Evidence linked");
  await button(page, "Today").click();
  await page.locator(".entry").click();
  await button(page, "Edit entry").click();
  await dialog(page).getByLabel("Details").fill("Walked after studying");
  await button(page, "Save changes").click();
  await expect(page.getByRole("status")).toContainText("Updated · Reflection");
  const pass = "synthetic memory passphrase";
  await button(page, "Data and privacy settings").click();
  await page.getByLabel("Passphrase", { exact: true }).fill(pass);
  await page.getByLabel("Confirm passphrase").fill(pass);
  const downloaded = page.waitForEvent("download");
  await button(page, "Download backup").click();
  const path = await (await downloaded).path();
  const clean = await browser.newPage();
  try {
    await clean.goto("/");
    await button(clean, "Data and privacy settings").click();
    await button(clean, "Restore").click();
    await clean.getByLabel("Encrypted backup").setInputFiles(path);
    await clean.getByLabel("Passphrase").fill(pass);
    await button(clean, "Review backup").click();
    await button(clean, "Replace local data").click();
    await expect(clean.getByRole("status")).toHaveText("Backup restored");
    await clean.reload();
    await expect(clean.locator(".entry")).toContainText(
      "Walked after studying",
    );
    await button(clean, "Memory").click();
    await expect(memory(clean, "Study routine")).toContainText(
      "Evidence changed",
    );
    await memory(clean, "Study routine").click();
    await expect(dialog(clean).locator("blockquote")).toContainText(
      "Walked before studying",
    );
    await expect(dialog(clean)).toContainText("Earlier revision");
  } finally {
    await clean.close();
  }
});

test("reporting a change preserves the old priority; correcting and undoing retain its sources", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  await page.getByLabel("Current focus").fill("Birdwatching");
  await button(page, "Review entries").click();
  await button(page, "Save 1 entry").click();
  await memory(page, "Birdwatching").click();
  await button(page, "Add a new report").click();
  await dialog(page).getByLabel("Details").fill("Painting");
  await button(page, "Save entry").click();
  const review = page.getByRole("dialog", { name: "Review memory" });
  await expect(review).toContainText("Birdwatching");
  await page.keyboard.press("Escape");
  await expect(dialog(page).getByLabel("Details")).toHaveValue("Painting");
  await expect(page.locator(".memoryEntries .entry")).toHaveCount(1);
  await button(page, "Save entry").click();
  await button(page, "Save both reports").click();
  await expect(memory(page, "Painting").locator(".memoryMeta")).toContainText(
    "Current",
  );
  await page.getByLabel("Search memories").fill("Birdwatching");
  await expect(
    memory(page, "Birdwatching").locator(".memoryMeta"),
  ).toContainText("Previous");
  await page.getByLabel("Search memories").clear();
  await memory(page, "Painting").click();
  await button(page, "Edit entry").click();
  await expect(dialog(page).getByLabel("Topic")).not.toBeEditable();
  await dialog(page).getByLabel("Details").fill("Watercolour");
  await dialog(page).getByLabel("Verification").selectOption("Confirmed");
  await button(page, "Save changes").click();
  await expect(memory(page, "Watercolour")).toContainText("Confirmed");
  await button(page, "Undo").click();
  await expect(page.getByRole("status")).toContainText("Change undone");
  await memory(page, "Painting").click();
  await page.locator("summary").click();
  await expect(page.locator(".revision b")).toHaveText([
    "Undo · v3",
    "Correction · v2",
    "Manual · v1",
  ]);
  await expect(page.locator(".revision").nth(1)).toContainText("Watercolour");
});

test("a goal requires fresh approval and a stale review cannot commit", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  await page.getByText("More prompts").click();
  await page.getByLabel("Long-term goal").fill("Finish the atlas");
  await button(page, "Review entries").click();
  await button(page, "Save 1 entry").click();
  await expect(page.getByRole("alert")).toContainText("Approve the goal");
  const consent = page.getByRole("checkbox", { name: /I approve/ });
  await consent.check();
  await button(page, "Edit details").click();
  await dialog(page).getByLabel("Details").fill("Finish the field atlas");
  await expect(consent).not.toBeChecked();
  await consent.check();
  const other = await context.newPage();
  await other.goto("/");
  await capture(other, "Note: Concurrent save");
  await button(page, "Save 1 entry").click();
  await expect(page.getByRole("alert")).toContainText("records changed");
  await button(page, "Edit").click();
  await button(page, "Review entries").click();
  await consent.check();
  await button(page, "Save 1 entry").click();
  await expect(memory(page, "Finish the field atlas")).toContainText("Goal");
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(2);
});
