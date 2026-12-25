import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const pass = "synthetic recovery drill";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const settings = (page: Page) =>
  button(page, "Data and privacy settings").click();
const close = (page: Page) => button(page, "Close").click();

test("an aborted journal write keeps the draft and never reports a save", async ({
  page,
}) => {
  await page.goto("/");
  await saveNote(page, "Committed first");
  // Force a real IndexedDB transaction abort in this disposable tab only.
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "revisions") this.transaction.abort();
      return request;
    };
  });
  const input = page.getByLabel("Capture an entry");
  await input.fill("Note: Keep this draft");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Could not save");
  await expect(input).toHaveValue("Note: Keep this draft");
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry")).toContainText("Committed first");
});

async function saveNote(page: Page, text: string) {
  const input = page.getByLabel("Capture an entry");
  await input.fill("Note: " + text);
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(page.getByRole("status")).toContainText("Saved · Note");
  await expect(
    page.locator(".entry").getByText(text, { exact: true }),
  ).toBeVisible();
}

async function backup(page: Page) {
  await settings(page);
  await page.getByLabel("Passphrase", { exact: true }).fill(pass);
  await page.getByLabel("Confirm passphrase").fill(pass);
  const download = page.waitForEvent("download");
  await button(page, "Download backup").click();
  const file = await download;
  await expect(page.getByText(/Last encrypted backup requested/)).toBeVisible();
  await close(page);
  return file.path();
}

async function exportRows(page: Page) {
  await settings(page);
  await button(page, "Export JSON").click();
  const download = page.waitForEvent("download");
  await button(page, "Download unencrypted JSON").click();
  const data = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  await close(page);
  return data.rows;
}

async function review(page: Page, path: string) {
  await settings(page);
  await button(page, "Restore").click();
  await page.getByLabel("Encrypted backup").setInputFiles(path);
  await page.getByLabel("Passphrase").fill(pass);
  await button(page, "Review backup").click();
}

test("personal backup verifies without replacing, then restores every revision in a clean browser", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await saveNote(page, "First version");
  await page.locator(".entry").click();
  await button(page, "Edit entry").click();
  await page.getByLabel("Details").fill("Second version");
  await button(page, "Save changes").click();
  await expect(page.getByRole("status")).toContainText("Updated · Note");
  await button(page, "Undo").click();
  await expect(page.getByRole("status")).toContainText("Change undone");
  await expect(page.locator(".entry")).toContainText("First version");
  const before = await exportRows(page);
  expect(before).toHaveLength(3);
  const path = await backup(page);
  await page.reload();
  await review(page, path);
  await expect(page.getByText(/Last encrypted backup requested/)).toBeVisible();
  await expect(page.getByText(/Verified: all 3 revisions match/)).toBeVisible();
  await expect(button(page, "Replace local data")).toHaveCount(0);
  await close(page);
  const clean = await browser.newPage();
  try {
    await clean.goto("/");
    await review(clean, path);
    await expect(
      clean.getByText(/Replace all 0 current entries/),
    ).toBeVisible();
    await button(clean, "Replace local data").click();
    await expect(clean.getByRole("status")).toHaveText("Backup restored");
    await clean.reload();
    await expect(clean.locator(".entry")).toHaveCount(1);
    await expect(clean.locator(".entry")).toContainText("First version");
    expect(await exportRows(clean)).toEqual(before);
    await settings(clean);
    await expect(clean.getByText(/No encrypted backup request/)).toBeVisible();
  } finally {
    await clean.close();
  }
});

test("demo and personal backups cannot cross profiles or share request status", async ({
  page,
}) => {
  await page.goto("/");
  await saveNote(page, "Personal example");
  const personal = await backup(page);
  await page.getByRole("link", { name: "Explore demo" }).click();
  await expect(page.locator(".entry")).toHaveCount(3);
  await review(page, personal);
  await expect(page.getByText(/other profile/)).toBeVisible();
  await expect(page.getByText(/No encrypted backup request/)).toBeVisible();
  await expect(button(page, "Replace local data")).toHaveCount(0);
  await close(page);
  const demo = await backup(page);
  await page.getByRole("link", { name: "Return to my profile" }).click();
  await review(page, demo);
  await expect(page.getByText(/other profile/)).toBeVisible();
  await expect(button(page, "Replace local data")).toHaveCount(0);
  await close(page);
  await page.reload();
  await button(page, "History").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry")).toContainText("Personal example");
});

test("a second tab invalidates a reviewed replacement and marks the request stale", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await saveNote(page, "Initial record");
  const path = await backup(page);
  await saveNote(page, "Before review");
  await review(page, path);
  await expect(page.getByText(/Records have changed since then/)).toBeVisible();
  await page
    .getByRole("checkbox", { name: /Replace my current history/ })
    .check();
  const other = await context.newPage();
  await other.goto("/");
  await saveNote(other, "Concurrent record");
  await expect(page.getByRole("alert")).toContainText("Records changed");
  await expect(button(page, "Replace local data")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".entry")).toHaveCount(3);
});

test("narrow-screen recovery exposes storage and backup state without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/?demo=1");
  await settings(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    /Storage: (persistent|best effort|unknown)/,
  );
  await expect(dialog).toContainText(/No encrypted backup request/);
  for (const tab of ["Restore", "Export JSON", "Back up"]) {
    await button(page, tab).press("Enter");
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(result.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(button(page, "Data and privacy settings")).toBeFocused();
});
