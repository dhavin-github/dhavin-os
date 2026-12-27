import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("default habit date follows Kolkata midnight while explicit dates stay put", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-07-06T18:29:45Z") });
  await page.goto("/");
  await button(page, "More").click();
  await button(page, "Habits").click();
  const field = page.getByLabel("Completion date");
  await expect(field).toHaveValue("2026-07-06");
  await page.clock.fastForward(30000);
  await expect(field).toHaveValue("2026-07-07");
  await field.fill("2026-06-30");
  await page.clock.fastForward(86400000);
  await expect(field).toHaveValue("2026-06-30");
});
test("retrospective reflection, review against a logged workout and explicit travel", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Capture an entry");
  await input.fill("Did push yesterday");
  await input.press("Enter");
  await expect(page.getByRole("status")).toContainText("Push workout");
  await input.fill("Reflection yesterday: push was tiring");
  await input.press("Enter");
  await expect(page.getByRole("dialog")).toContainText(
    "separate journal entry",
  );
  await button(page, "Save separately").click();
  await expect(page.getByRole("status")).toContainText("Saved · Reflection");
  await button(page, "Reflection").click();
  await page.getByLabel("Details").fill("Riding the train");
  await page.getByLabel("Mood").selectOption("Good");
  await page.getByLabel("Energy").selectOption("Low");
  await page.getByLabel("Travelling").check();
  await button(page, "Save entry").click();
  await expect(page.locator(".entry")).toContainText("Travel");
  await button(page, "History").click();
  await page.getByRole("button", { name: /Day summary/ }).click();
  await expect(page.locator(".dayReview")).toContainText(
    "Activity not reported",
  );
  await expect(page.locator(".dayReview")).toContainText("Energy: Low");
  await expect(page.locator(".entry")).toHaveCount(3);
});
test("log a custom workout and a pinned habit on a phone-sized screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await button(page, "Workout").click();
  await page.getByLabel("Details").fill("Climbing");
  await page.getByLabel("Activity").selectOption("Custom");
  await page.getByLabel("Duration (min)").fill("0");
  await button(page, "Save entry").click();
  await expect(page.getByLabel("Duration (min)")).toHaveValue("0");
  await page.getByLabel("Duration (min)").fill("15");
  await page.getByLabel("Body weight").fill("69.5");
  await button(page, "Save entry").click();
  await expect(page.locator(".entry")).toContainText("15 min · 69.5 kg");
  await button(page, "More").click();
  await button(page, "Habits").click();
  await page.getByLabel("Habit name").fill("Stretch");
  await button(page, "Add habit").click();
  await button(page, "Pin to Today").click();
  await expect(button(page, "Unpin")).toBeVisible();
  await button(page, "Today").click();
  await page.locator(".habits button").click();
  await expect(page.locator(".habits button")).toBeDisabled();
  await expect(page.locator(".entry")).toHaveCount(2);
  await button(page, "Undo").click();
  await expect(page.getByRole("status")).toContainText("undone");
  await page.reload();
  await expect(page.locator(".habits button")).toBeEnabled();
  await expect(page.locator(".entry")).toHaveCount(1);
});
