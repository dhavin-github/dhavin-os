import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
const secret = "synthetic-vault-phrase-81727";
const phrase = "independent synthetic backup";
const marker = "test-only-river-773401";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const settings = (page: Page) =>
  button(page, "Data and privacy settings").click();
async function unlock(page: Page, value = secret) {
  await field(page, "Vault password").fill(value);
  await button(page, "Unlock").click();
}
async function enable(page: Page, path?: string) {
  await settings(page);
  await button(page, "Enable vault").click();
  if (path) {
    await field(page, "Current encrypted backup").setInputFiles(path);
    await field(page, "Backup passphrase").fill(phrase);
  }
  await field(page, "Vault password").fill(secret);
  await field(page, "Confirm vault password").fill(secret);
  await button(page, "Create encrypted vault").click();
  await expect(button(page, "Unlock")).toBeVisible();
}
async function backup(page: Page) {
  await settings(page);
  await field(page, "Passphrase").fill(phrase);
  await field(page, "Confirm passphrase").fill(phrase);
  const download = page.waitForEvent("download");
  await button(page, "Download backup").click();
  const path = await (await download).path();
  await expect(page.getByText(/Last encrypted backup requested/)).toBeVisible();
  await button(page, "Close").click();
  return path;
}
async function capture(page: Page, text: string) {
  const input = field(page, "Capture an entry");
  await input.fill("Note: " + text);
  await input.press("Enter");
  await expect(page.locator(".entry").filter({ hasText: text })).toHaveCount(1);
}
async function locked(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Vault locked" }),
  ).toBeVisible();
  await expect(page.getByText(marker, { exact: false })).toHaveCount(0);
  await expect(button(page, "History")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
test("vault rotation requires a matching backup and the current password, then retires the previous password", async ({
  page,
}) => {
  await page.goto("/");
  await enable(page);
  await unlock(page);
  await capture(page, marker);
  await settings(page);
  await field(page, "Passphrase").fill(secret);
  await field(page, "Confirm passphrase").fill(secret);
  await button(page, "Download backup").click();
  await expect(
    page.getByText(/Choose a backup passphrase different/),
  ).toBeVisible();
  await button(page, "Close").click();
  const stale = await backup(page);
  await capture(page, "after backup");
  const fresh = await backup(page);
  await settings(page);
  await button(page, "Change vault password").click();
  const next = secret + " updated";
  await field(page, "Current vault password").fill(secret + "wrong");
  await field(page, "Current encrypted backup").setInputFiles(stale);
  await field(page, "Backup passphrase").fill(phrase);
  await field(page, "Vault password").fill(next);
  await field(page, "Confirm vault password").fill(next);
  await button(page, "Re-encrypt and lock").click();
  await expect(page.getByRole("alert")).toContainText("Could not unlock");
  await field(page, "Current vault password").fill(secret);
  await button(page, "Re-encrypt and lock").click();
  await expect(page.getByRole("alert")).toContainText(
    "match all current revisions",
  );
  await field(page, "Current encrypted backup").setInputFiles(fresh);
  await button(page, "Re-encrypt and lock").click();
  await locked(page);
  await unlock(page);
  await expect(page.getByRole("alert")).toContainText("Could not unlock");
  await unlock(page, next);
  await expect(page.locator(".entry")).toHaveCount(2);
  await verifyStorage(page);
});

async function verifyStorage(page: Page) {
  const state = await page.evaluate(async (needle) => {
    const open = indexedDB.open("dhavin-profile");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const result: Record<string, number> = {};
    let clear = false;
    for (const name of db.objectStoreNames) {
      const req = db.transaction(name).objectStore(name).getAll();
      const content = await new Promise<unknown[]>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      result[name] = content.length;
      if (JSON.stringify(content).includes(needle)) clear = true;
    }
    db.close();
    const web = JSON.stringify([localStorage, sessionStorage]);
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        if (req.url.includes("/__local/") || req.url.includes(needle))
          clear = true;
        const r = await cache.match(req);
        if (
          r &&
          /json|html|javascript|text/i.test(
            r.headers.get("Content-Type") ?? "",
          ) &&
          (await r.text()).includes(needle)
        )
          clear = true;
      }
    }
    return { result, clear: clear || web.includes(needle) };
  }, marker);
  expect(state).toEqual({
    result: { revisions: 0, recovery: 0, vault: 1 },
    clear: false,
  });
}
test("upgrade a plaintext journal, lock two tabs, exclude exports, recover to a fresh vault", async ({
  page,
  context,
  browser,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const leaks: string[] = [];
  page.on("console", (e) => {
    if (e.text().includes(marker) || e.text().includes(secret))
      leaks.push("console");
  });
  page.on("request", (r) => {
    if (
      [r.url(), r.postData() ?? ""].some(
        (x) => x.includes(marker) || x.includes(secret),
      )
    )
      leaks.push("request");
  });
  await page.goto("/");
  await capture(page, marker);
  const file = await backup(page);
  await enable(page, file);
  await locked(page);
  await verifyStorage(page);
  await unlock(page, secret + "wrong");
  await expect(page.getByRole("alert")).toContainText("Could not unlock");
  await locked(page);
  await unlock(page);
  await expect(page.locator(".entry")).toContainText(marker);
  await settings(page);
  await expect(button(page, "Export JSON")).toHaveCount(0);
  await expect(page.getByText(/Last encrypted backup requested/)).toBeVisible();
  await button(page, "Close").click();
  const other = await context.newPage();
  await other.goto("/");
  await locked(other);
  await unlock(other);
  await expect(other.locator(".entry")).toContainText(marker);
  await button(other, "Assistant").click();
  await other
    .getByRole("textbox", { name: "Message" })
    .fill("unsaved-private-canary");
  await button(page, "Lock vault").click();
  await locked(page);
  await locked(other);
  await other.close();
  await page.reload();
  await locked(page);
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((x) => x.id)).toEqual([]);
  await unlock(page);
  await capture(page, "after vault");
  const secure = await backup(page);
  const envelope = await readFile(secure, "utf8");
  expect(envelope).not.toContain(marker);
  expect(JSON.parse(envelope).format).toBe("dhavin/6");
  await verifyStorage(page);
  expect(leaks).toEqual([]);
  const target = await browser.newPage();
  try {
    await target.goto("/");
    await enable(target);
    await unlock(target);
    await settings(target);
    await button(target, "Restore").click();
    await field(target, "Encrypted backup").setInputFiles(secure);
    await field(target, "Passphrase").fill(phrase);
    await button(target, "Review backup").click();
    await button(target, "Replace local data").click();
    await expect(target.getByRole("status")).toHaveText("Backup restored");
    await target.reload();
    await locked(target);
    await unlock(target);
    await expect(target.locator(".entry")).toHaveCount(2);
    await expect(
      target.locator(".entry").filter({ hasText: marker }),
    ).toHaveCount(1);
    await verifyStorage(target);
  } finally {
    await target.close();
  }
});
test("visible idle timeout, short tab switch and long backgrounding close drafts and require fresh unlock offline", async ({
  page,
  context,
}) => {
  await page.clock.install();
  await page.goto("/");
  await enable(page);
  await unlock(page);
  await capture(page, marker);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  const hidden = async (value: boolean) =>
    page.evaluate((flag) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: flag,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  await hidden(true);
  await page.clock.fastForward(5000);
  await hidden(false);
  await page.clock.fastForward(35000);
  await expect(page.locator(".entry")).toContainText(marker);
  await button(page, "Private chat").click();
  await page.getByRole("textbox", { name: "Message" }).fill("temporary only");
  await page.clock.fastForward(301000);
  await locked(page);
  await unlock(page);
  await expect(page.locator(".entry")).toContainText(marker);
  await hidden(true);
  await page.clock.fastForward(31000);
  await hidden(false);
  await locked(page);
  await page.reload();
  await locked(page);
  await unlock(page);
  await expect(page.locator(".entry")).toContainText(marker);
});
