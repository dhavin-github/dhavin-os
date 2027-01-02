import { test, expect, type Page } from "@playwright/test";
import { grounded, type ConversationInput } from "../src/conversation";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const source = (page: Page, name: RegExp) =>
  page.getByRole("checkbox", { name });
const question = (page: Page) => page.getByLabel("Memory question");
const latest = (page: Page) =>
  page.locator(".memoryConversation .exchange").first();

async function prepare(page: Page) {
  await page.goto("/");
  await button(page, "Set up memory").click();
  await page.getByLabel("Current focus").fill("Finish the atlas");
  await page.getByLabel("Usual routine").fill("Study at 09:00");
  await page.getByLabel("Background notes").fill("Synthetic private draft");
  await button(page, "Review entries").click();
  for (const text of ["Finish the atlas", "Study at 09:00"]) {
    const item = page.locator(".proposal").filter({ hasText: text });
    await item.getByRole("button", { name: "Edit details" }).click();
    await item.getByLabel("Verification").selectOption("Confirmed");
    await item.getByRole("button", { name: "Finish editing" }).click();
  }
  await button(page, "Save 3 entries").click();
  await expect(page.getByRole("status")).toHaveText("Starting entries saved");
  await button(page, "Dismiss").click();
  await button(page, "Assistant").click();
  await button(page, "Ask memories").click();
}

test("read-only memory follow-ups use selected evidence, not unverified or private context", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") posts.push(req.url());
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await prepare(page);
  await expect(page.getByRole("dialog")).not.toContainText(
    "Synthetic private draft",
  );
  await question(page).fill("What should I focus on?");
  await expect(button(page, "Ask Qwen")).toBeDisabled();
  await source(page, /Current focus/).check();
  await source(page, /Usual routine/).check();
  await question(page).press("Enter");
  await expect(latest(page)).toContainText("Finish the atlas” [M1]");
  await expect(latest(page)).toContainText("Local search · no model");
  await question(page).fill("And what about my schedule?");
  await button(page, "Ask locally").click();
  await expect(latest(page)).toContainText("Study at 09:00” [M2]");
  await question(page).fill("When was that?");
  await question(page).press("Enter");
  await expect(latest(page).locator(".memoryAnswer")).toHaveText(
    /\d{4}-\d{2}-\d{2} \[M2\]/,
  );
  await question(page).fill("Please schedule a new meeting");
  await button(page, "Ask Qwen").click();
  await expect(latest(page)).toContainText("Nothing was changed");
  await expect(button(page, "Keep exchange")).toHaveCount(0);
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await source(page, /Current focus/).uncheck();
  await expect(page.locator(".memoryAnswer")).toHaveCount(0);
  await button(page, "Close").click();
  await expect(page.locator(".memoryEntries .entry")).toHaveCount(3);
  await button(page, "Today").click();
  const initial = "What should I focus on?";
  await page.getByLabel("Capture an entry").fill(initial);
  await button(page, "Assistant").click();
  await button(page, "Ask memories").click();
  await expect(question(page)).toHaveValue(initial);
  await expect(button(page, "Ask Qwen")).toBeDisabled();
  await button(page, "Close").click();
  await button(page, "Private chat").click();
  await expect(button(page, "Ask memories")).toHaveCount(0);
  await expect(button(page, "Ask Qwen")).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("Qwen is opt-in per question, sends only checked sources and falls back on ungrounded output", async ({
  page,
}) => {
  const requests: ConversationInput[] = [];
  await page.route("**/__local/conversation", async (route) => {
    const data = route.request().postDataJSON() as ConversationInput;
    requests.push(data);
    if (requests.length === 1)
      return route.fulfill({ json: grounded(data, { refs: ["M1"] }) });
    return route.fulfill({
      json: { refs: ["M1"], answer: "<b>Meeting was scheduled</b>" },
    });
  });
  await prepare(page);
  await source(page, /Current focus/).check();
  await question(page).fill("Local-only question about the atlas");
  await question(page).press("Enter");
  await expect(latest(page)).toContainText("Local search");
  await question(page).fill("What should I focus on?");
  await button(page, "Ask Qwen").click();
  await expect(latest(page)).toContainText("Qwen selected sources");
  expect(requests).toHaveLength(1);
  expect(requests[0].memories).toHaveLength(1);
  expect(JSON.stringify(requests)).not.toMatch(
    /Local-only|Study at|private draft|original|evidence|apiKey/,
  );
  await question(page).fill("When was that?");
  await button(page, "Ask Qwen").click();
  await expect(latest(page)).toContainText("used local search");
  expect(requests[1].previous).toEqual({
    question: requests[0].question,
    refs: ["M1"],
  });
  await expect(latest(page)).not.toContainText("Meeting was scheduled");
  await expect(latest(page)).toContainText("revision 1");
  await button(page, "Back to assistant").click();
  await button(page, "Ask memories").click();
  await expect(page.locator(".memoryAnswer")).toHaveCount(0);
  await expect(source(page, /Current focus/)).not.toBeChecked();
});
