import { chromium, test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { mkdtempDisposable } from "node:fs/promises";
import { join } from "node:path";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function command(p: Page, text: string) {
  const input = p.getByLabel("Capture an entry");
  await input.fill(text);
  await input.press("Enter");
}
// Draft text is also visible in the composer/editor before IndexedDB commits.
async function expectSaved(p: Page, text: string, action = "Saved") {
  await expect(p.getByRole("status")).toContainText(action + " ·");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(
    p.locator(".entry").getByText(text, { exact: true }),
  ).toBeVisible();
}
async function landing(p: Page) {
  await p.goto("/?demo=1");
  await expect(p.locator(".entry")).toHaveCount(3);
}
test("keyboard capture, unsupported requests, undo and correction evidence", async ({
  page,
}) => {
  await landing(page);
  for (const text of [
    "Pay for lunch",
    "Email my notes",
    "Move my lab to 9",
    "I did push and should run",
  ]) {
    await command(page, text);
    await expect(page.getByText(/Nothing was saved/)).toBeVisible();
    await expect(page.locator(".entry")).toHaveCount(3);
  }
  await command(page, "Note: one");
  await expectSaved(page, "one");
  await expect(page.locator(".entry")).toHaveCount(4);
  await button(page, "Undo").press("Enter");
  await expect(page.getByRole("status")).toContainText("Change undone");
  await expect(page.locator(".entry")).toHaveCount(3);
  await command(page, "Reflection: testing the keyboard");
  await expectSaved(page, "testing the keyboard");
  await page
    .getByRole("button", { name: /testing the keyboard/ })
    .press("Enter");
  await button(page, "Edit entry").press("Enter");
  await expect(page.getByLabel("Details")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Corrected words");
  await button(page, "Save changes").press("Enter");
  await expectSaved(page, "Corrected words", "Updated");
  await page.reload();
  await button(page, "History").press("Enter");
  await page.getByLabel("Search entries").fill("corrected");
  await expect(page.locator(".entry")).toHaveCount(1);
  await page.locator(".entry").press("Enter");
  await page.locator("summary").press("Enter");
  await expect(page.locator(".revision b")).toHaveText([
    "Correction · v2",
    "Command · v1",
  ]);
  await expect(
    page.getByText("Input · Reflection: testing the keyboard"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".entry")).toBeFocused();
});
test("Kolkata day, retrospective workout and evidence for changing preferences", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-07-07T18:35:00Z"));
  await landing(page);
  await expect(page.getByText("Wednesday 8 July")).toBeVisible();
  await command(page, "Did push yesterday");
  await expect(page.getByRole("status")).toContainText("Push workout");
  await expect(page.locator(".entry")).toHaveCount(3);
  await button(page, "History").click();
  await page.getByLabel("Event date").fill("2026-07-07");
  await page.getByLabel("Entry type").selectOption("Workout");
  await expect(page.locator(".entry")).toHaveCount(1);
  await button(page, "Capture").click();
  await command(page, "I prefer evening workouts");
  await expect(page.getByRole("dialog")).toContainText("morning");
  await button(page, "Save both reports").click();
  await button(page, "Memory").click();
  await expect(page.locator(".memory button").first()).toContainText("evening");
  await expect(page.locator(".memory button").last()).toContainText("morning");
});
test("offline cold page and manual capture with no external requests", async ({
  page,
  context,
}) => {
  const domains = new Set<string>();
  context.on("request", (r) => domains.add(new URL(r.url()).hostname));
  await landing(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  const other = await context.newPage();
  await page.close();
  await landing(other);
  await button(other, "Note").click();
  await other.getByLabel("Details").fill("Offline note");
  await button(other, "Save entry").click();
  await expectSaved(other, "Offline note");
  await other.reload();
  await button(other, "History").click();
  await expect(other.getByText("Offline note")).toBeVisible();
  expect([...domains]).toEqual(["127.0.0.1"]);
});
test("encrypted download and restore across isolated browser profiles", async ({
  page,
  browser,
}) => {
  const pass = "synthetic-words-only";
  await landing(page);
  await command(page, "Note: across profiles");
  await expectSaved(page, "across profiles");
  await button(page, "Data and privacy settings").click();
  await page.getByLabel("Passphrase", { exact: true }).fill(pass);
  await page.getByLabel("Confirm passphrase").fill(pass);
  const download = page.waitForEvent("download");
  await button(page, "Download backup").click();
  const file = await download;
  const clean = await browser.newPage();
  await landing(clean);
  await button(clean, "Data and privacy settings").click();
  await button(clean, "Restore").click();
  await clean.getByLabel("Encrypted backup").setInputFiles(await file.path());
  await clean.getByLabel("Passphrase").fill("a wrong phrase");
  await button(clean, "Review backup").click();
  await expect(clean.getByText(/Could not open/)).toBeVisible();
  await clean.getByLabel("Passphrase").fill(pass);
  await button(clean, "Review backup").click();
  await expect(clean.getByText(/Replace all/)).toBeVisible();
  await expect(clean.locator(".entry")).toHaveCount(3);
  await button(clean, "Replace local data").click();
  await expect(clean.getByRole("checkbox")).not.toBeChecked();
  await expect(clean.locator(".entry")).toHaveCount(3);
  await clean
    .getByRole("checkbox", { name: /Replace my current history/ })
    .check();
  await button(clean, "Replace local data").click();
  await expect(clean.getByText("across profiles")).toBeVisible();
  await clean.reload();
  await expect(clean.locator(".entry")).toHaveCount(4);
  await clean.close();
});
for (const width of [320, 390, 768, 1366]) {
  test("layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await landing(page);
    for (const tab of ["Today", "History", "Memory"]) {
      await button(page, tab).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (width === 390) {
        const result = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        ).toEqual([]);
      }
    }
    await button(page, "Capture").click();
    await button(page, "Reflection").click();
    await page.getByLabel("Details").fill("Works on mobile");
    await button(page, "Save entry").click();
    await expectSaved(page, "Works on mobile");
  });
}
test("manual preference review is labelled and corrections retain the topic", async ({
  page,
}) => {
  await landing(page);
  await button(page, "Preference").click();
  await page.getByLabel("Topic").fill("Workout time");
  await page
    .getByLabel("Preference", { exact: true })
    .filter({ visible: true })
    .last()
    .fill("afternoon");
  await button(page, "Save entry").click();
  await expect(
    page.getByRole("dialog", { name: "Review preference" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Topic")).toHaveValue("Workout time");
  await button(page, "Save entry").click();
  await button(page, "Save both reports").click();
  await page.locator(".entry").filter({ hasText: "afternoon" }).click();
  await button(page, "Edit entry").click();
  await expect(page.getByLabel("Topic")).not.toBeEditable();
});
test("a browser process restart retains the shell and journal offline", async ({}, info) => {
  // Keep Chromium's nested service-worker cache paths short on Windows.
  await using dir = await mkdtempDisposable(
    join(info.project.outputDir, "pw-"),
  );
  const launch = (offline: boolean) =>
    chromium.launchPersistentContext(dir.path, {
      offline,
      executablePath: process.env.CHROMIUM_PATH,
    });
  const url = "http://127.0.0.1:4181/?demo=1";
  const original = await launch(false);
  try {
    const page = await original.newPage();
    await page.goto(url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await command(page, "Note: persists on disk");
    await expectSaved(page, "persists on disk");
  } finally {
    await original.close();
  }
  const reopened = await launch(true);
  try {
    const page = await reopened.newPage();
    await page.goto(url);
    await expect(page.getByText("Offline", { exact: true })).toBeVisible();
    await expect(
      page.locator(".entry").getByText("persists on disk"),
    ).toBeVisible();
    await command(page, "Reflection: back offline");
    await expectSaved(page, "back offline");
    await page.reload();
    await expect(page.locator(".entry")).toHaveCount(5);
    await expect(
      page.locator(".entry").getByText("back offline"),
    ).toBeVisible();
  } finally {
    await reopened.close();
  }
});

test("review starting context, skip an item, then retrieve it offline", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await button(page, "Set up memory").click();
  await page.getByLabel("Preferred name").fill("River");
  await page.getByLabel("Current focus").fill("Bird photography");
  await page
    .getByLabel("Background notes")
    .fill("Schedule a walk tomorrow.\nDid push yesterday");
  await button(page, "Review entries").click();
  await page.getByRole("checkbox", { name: /Current focus/ }).uncheck();
  await button(page, "Edit").click();
  await button(page, "Review entries").click();
  await expect(
    page.getByRole("checkbox", { name: /Current focus/ }),
  ).not.toBeChecked();
  await button(page, "Save 2 entries").click();
  await expect(page.getByText("River", { exact: true })).toBeVisible();
  await expect(page.getByText("Bird photography")).toHaveCount(0);
  await button(page, "Today").click();
  await expect(page.locator("h1")).toContainText("River");
  await expect(page.locator(".entry")).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  await button(page, "History").click();
  await page.getByLabel("Search entries").fill("walk tomorrow");
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry strong")).toHaveText("Context");
  await page.locator(".entry").click();
  await button(page, "Edit entry").click();
  await page.getByLabel("Details").fill("Edited notes");
  await button(page, "Save changes").click();
  await button(page, "Memory").click();
  await expect(page.getByText("Edited notes")).toBeVisible();
  await context.setOffline(false);
  await landing(page);
  await expect(page.locator("h1")).not.toContainText("River");
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("River");
});
test("discarding a review leaves the profile empty", async ({ page }) => {
  await page.goto("/");
  await button(page, "Set up memory").click();
  await page.getByLabel("Preferred name").fill("Sky");
  await button(page, "Review entries").click();
  await button(page, "Close").click();
  await page.reload();
  await button(page, "History").click();
  await expect(page.getByText(/No matching records/)).toBeVisible();
});
