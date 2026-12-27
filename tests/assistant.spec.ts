import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

const example =
  "Had my usual shake with an extra banana, finished a push workout, felt tired today and need to finish the second Fanout module by Saturday.";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const capture = (page: Page) => page.getByLabel("Capture an entry");
const message = (page: Page) => page.getByRole("textbox", { name: "Message" });
const card = (page: Page, kind: string) =>
  page
    .locator(".intent")
    .filter({ has: page.getByText(kind, { exact: true }) });
const settings = (page: Page) =>
  button(page, "Data and privacy settings").click();
async function snapshot(page: Page) {
  await settings(page);
  await button(page, "Export JSON").click();
  const download = page.waitForEvent("download");
  await button(page, "Download unencrypted JSON").click();
  const data = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  await button(page, "Close").click();
  return data;
}

test("A04: separate serving, workout, reflection and unscheduled task; v5 recovery in a fresh profile", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await button(page, "More").click();
  await button(page, "Nutrition").click();
  await button(page, "Try sample shake").click();
  await button(page, "Save recipe").click();
  await expect(button(page, "Edit recipe Usual shake")).toBeVisible();
  await button(page, "Today").click();
  await capture(page).fill(example);
  await capture(page).press("Enter");
  await expect(page.locator(".intent strong")).toHaveText([
    "Meal",
    "Workout",
    "Reflection",
    "Task",
  ]);
  await expect(card(page, "Meal")).toContainText("140 kcal");
  await expect(card(page, "Workout")).toContainText("Awaiting confirmation");
  await expect(card(page, "Task")).toContainText("Inbox only");
  expect(
    await page
      .getByRole("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("review.png") });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
  await button(page, "Record meal").click();
  await expect(card(page, "Meal")).toContainText("Recorded");
  await expect(capture(page)).not.toHaveValue(/shake/);
  await expect(capture(page)).toHaveValue(/Fanout/);
  await button(page, "Record workout").click();
  await expect(card(page, "Workout")).toContainText("Recorded");
  await button(page, "Record reflection").click();
  await expect(card(page, "Reflection")).toContainText("Recorded");
  await button(page, "Keep in Inbox").click();
  await expect(card(page, "Task")).toContainText("unscheduled");
  await expect(capture(page)).toHaveValue("");
  await button(page, "Keep exchange").click();
  await expect(button(page, "Undo kept exchange")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Inbox").click();
  await expect(page.locator(".planProposal")).toContainText("Fanout");
  await button(page, "Week").click();
  await expect(page.locator(".planWeek .planSlot")).toHaveCount(0);
  const before = await snapshot(page);
  expect(before.format).toBe("dhavin/5");
  expect(before.rows).toHaveLength(6);
  await settings(page);
  const pass = "synthetic exchange recovery";
  await page.getByLabel("Passphrase", { exact: true }).fill(pass);
  await page.getByLabel("Confirm passphrase").fill(pass);
  const download = page.waitForEvent("download");
  await button(page, "Download backup").click();
  const file = await (await download).path();
  const next = await browser.newPage();
  try {
    await next.goto("/");
    await settings(next);
    await button(next, "Restore").click();
    await next.getByLabel("Encrypted backup").setInputFiles(file);
    await next.getByLabel("Passphrase").fill(pass);
    await button(next, "Review backup").click();
    await expect(next.getByText(/Replace all 0 current entries/)).toBeVisible();
    await button(next, "Replace local data").click();
    await expect(next.getByRole("status")).toHaveText("Backup restored");
    await next.reload();
    expect((await snapshot(next)).rows).toEqual(before.rows);
    await button(next, "Assistant").click();
    await next.getByText("Conversation history (1)").click();
    await expect(next.locator(".savedChat")).toContainText(example);
    await message(next).fill("How many calories today?");
    await message(next).press("Enter");
    await expect(card(next, "History")).toContainText("140 kcal");
  } finally {
    await next.close();
  }
});

test("private chat stays local and out of revisions, even when querying existing logs offline", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") requests.push(req.url());
  });
  await page.goto("/");
  await capture(page).fill("Note: A synthetic finding");
  await capture(page).press("Enter");
  await expect(page.locator(".entry")).toContainText("synthetic finding");
  const before = await snapshot(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await button(page, "Private chat").click();
  await message(page).fill("What did I log today?");
  await message(page).press("Enter");
  await expect(card(page, "History")).toContainText("synthetic finding");
  await message(page).fill("Note: ephemeral-synthetic-secret");
  await message(page).press("Enter");
  await expect(card(page, "Note")).toContainText("Read-only");
  for (const label of [
    "Record note",
    "Keep exchange",
    "Try local model",
    "Review or correct latest log",
  ])
    await expect(button(page, label)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload();
  await button(page, "Assistant").click();
  await expect(page.getByRole("dialog")).not.toContainText(
    "ephemeral-synthetic-secret",
  );
  await expect(page.getByText("Conversation history (0)")).toBeVisible();
  await button(page, "Close").click();
  expect((await snapshot(page)).rows).toEqual(before.rows);
  expect(requests).toEqual([]);
});

test("model unavailable, unsupported action, clarification, individual rejection and undo", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Assistant").press("Enter");
  await expect(message(page)).toBeFocused();
  await message(page).fill("Felt tired today and did push");
  const request = page.waitForRequest("**/__local/language");
  await button(page, "Try local model").click();
  expect((await request).postDataJSON()).toEqual({
    text: "Felt tired today and did push",
  });
  await expect(page.getByRole("alert")).toContainText("AI unavailable");
  await expect(message(page)).toHaveValue("Felt tired today and did push");
  await button(page, "Review request").click();
  await card(page, "Reflection")
    .getByRole("button", { name: "Reject" })
    .click();
  await expect(card(page, "Reflection")).toContainText("Dismissed");
  await button(page, "Record workout").press("Enter");
  await expect(card(page, "Workout")).toContainText("Recorded");
  await button(page, "Undo").click();
  await expect(card(page, "Workout")).toContainText("Undone");
  await message(page).fill("Had my usual shake");
  await message(page).press("Enter");
  await expect(card(page, "Meal")).toContainText("Requires clarification");
  await message(page).fill("Send my journal");
  await message(page).press("Enter");
  await expect(card(page, "Unsupported")).toContainText(
    "nothing will be changed",
  );
  await button(page, "Close").click();
  await expect(page.locator(".entry")).toHaveCount(0);
  const data = await snapshot(page);
  expect(data.rows).toHaveLength(2);
  expect(data.rows.map((r: { source: string }) => r.source)).toEqual(
    expect.arrayContaining(["Command", "Undo"]),
  );
});

test("over-limit composer remains editable, and corrections are reflected in new answers", async ({
  page,
}) => {
  await page.goto("/");
  const over = Array(9).fill("did push").join(", ");
  await capture(page).fill(over);
  await button(page, "Assistant").click();
  await expect(page.getByRole("alert")).toContainText("eight");
  await expect(message(page)).toHaveValue(over);
  await button(page, "Close").click();
  await expect(capture(page)).toHaveValue(over);
  await capture(page).fill("Note: blue pens");
  await capture(page).press("Enter");
  await expect(page.locator(".entry")).toContainText("blue pens");
  await button(page, "Assistant").click();
  await button(page, "Review or correct latest log").click();
  await button(page, "Edit entry").click();
  await page.getByLabel("Details").fill("green pens");
  await button(page, "Save changes").click();
  await expect(page.getByRole("status")).toContainText("Updated");
  await button(page, "History").click();
  await button(page, "Assistant").click();
  await message(page).fill("What did I log today?");
  await message(page).press("Enter");
  await expect(card(page, "History")).toContainText("green pens");
  await expect(card(page, "History")).not.toContainText("blue pens");
});
