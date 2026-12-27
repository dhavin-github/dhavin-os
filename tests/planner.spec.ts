import { expect, test, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const sheet = (p: Page) => p.getByRole("dialog");
const scheduled = (p: Page, text: string) =>
  p.locator(".planWeek .planSlot").filter({ hasText: text });
const proposal = (p: Page, text: string) =>
  p.locator(".planProposal").filter({ hasText: text });
async function open(p: Page, section: string) {
  await p.clock.setFixedTime(new Date("2026-07-06T02:30:00Z"));
  await p.goto("/");
  await button(p, section).click();
}
async function block(
  p: Page,
  title: string,
  type: string,
  start: string,
  minutes: number,
) {
  await button(p, "Add block").click();
  await sheet(p).getByLabel("Task title").fill(title);
  await sheet(p).getByLabel("Block type").selectOption(type);
  await sheet(p).getByLabel("Start time").fill(start);
  await sheet(p).getByLabel("Duration in minutes").fill(String(minutes));
  await button(p, "Approve block").click();
  await expect(sheet(p)).toHaveCount(0);
  await expect(scheduled(p, title)).toContainText(start);
}

test("A01: weekly proposals can be revised and declined independently without booking or duplication", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 790 });
  await open(page, "Week");
  await expect(page.locator(".planDay h3").first()).toContainText("Mon");
  await expect(page.locator(".planDay h3").last()).toContainText("Sun");
  const prepare = async () => {
    await button(page, "Propose sessions").press("Enter");
    await sheet(page).getByLabel("Session title").fill("Field studies");
    await sheet(page).getByLabel("Monday").check();
    await sheet(page).getByLabel("Wednesday").check();
    await sheet(page).getByLabel("Start time").fill("11:00");
    await button(page, "Review sessions").click();
  };
  await prepare();
  await expect(proposal(page, "Field studies")).toHaveCount(2);
  await expect(scheduled(page, "Field studies")).toHaveCount(0);
  await proposal(page, "Field studies")
    .first()
    .getByRole("button", { name: "Review", exact: true })
    .press("Enter");
  await sheet(page).getByLabel("Task title").fill("Field study · birds");
  await sheet(page).getByLabel("Start time").fill("10:30");
  await button(page, "Approve block").click();
  await expect(scheduled(page, "Field study · birds")).toContainText("10:30");
  await prepare();
  await expect(page.getByText(/2 duplicates skipped/)).toBeVisible();
  await expect(proposal(page, "Field studies")).toHaveCount(1);
  await proposal(page, "Field studies")
    .getByRole("button", { name: "Reject", exact: true })
    .click();
  await expect(proposal(page, "Field studies")).toHaveCount(0);
  await page.reload();
  await button(page, "Week").click();
  await expect(page.locator(".planWeek .planSlot")).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  const scan = await new AxeBuilder({ page })
    .include(".planner")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
});
test("A02: a lab extension offers a move for one flexible session, preserving downtime and other blocks", async ({
  page,
}) => {
  await open(page, "Week");
  await block(page, "College lab", "Fixed", "13:00", 60);
  await block(page, "Push workout", "Flexible", "14:00", 45);
  await block(page, "Rest", "Protected", "15:00", 60);
  await block(page, "Reading", "Flexible", "17:00", 30);
  await scheduled(page, "College lab").click();
  await sheet(page).getByLabel("Duration in minutes").fill("120");
  await expect(sheet(page)).toContainText("Scheduling conflict");
  await expect(button(page, "Approve change")).toBeDisabled();
  await expect(scheduled(page, "Push workout")).toContainText("14:00");
  await sheet(page)
    .getByRole("button", { name: /Approve move.*16:00/ })
    .click();
  await expect(scheduled(page, "Push workout")).toContainText("16:00");
  await expect(scheduled(page, "College lab")).toContainText("14:00");
  await expect(button(page, "Approve change")).toBeDisabled();
  const consent = sheet(page).getByRole("checkbox", { name: /I approve/ });
  await consent.check();
  await sheet(page).getByLabel("Duration in minutes").fill("115");
  await expect(consent).not.toBeChecked();
  await sheet(page).getByLabel("Duration in minutes").fill("120");
  await consent.check();
  await button(page, "Approve change").click();
  await expect(scheduled(page, "College lab")).toContainText("15:00");
  await expect(scheduled(page, "Reading")).toContainText("17:00");
  await expect(scheduled(page, "Rest")).toContainText("15:00");
  await button(page, "Today").click();
  await expect(page.locator(".planToday")).toContainText("College lab");
  await expect(page.locator(".planToday")).toContainText("Next action");
});

test("Inbox: unscheduled ideas, offline approval, stale edits and rejection", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page, "Inbox");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page
    .getByLabel("Brain dump")
    .fill("Read sometime\n2026-07-08 16:30 | Seminar\nread sometime");
  await button(page, "Review ideas").click();
  await expect(proposal(page, "Read sometime")).toHaveCount(1);
  await proposal(page, "Seminar")
    .getByRole("button", { name: "Keep in Inbox" })
    .click();
  await expect(proposal(page, "Seminar")).toContainText("In Inbox");
  await proposal(page, "Read sometime")
    .getByRole("button", { name: "Review" })
    .click();
  await expect(sheet(page).getByLabel("Block type")).toHaveValue("Unscheduled");
  await button(page, "Accept unscheduled").click();
  await expect(page.locator(".planSlot")).toContainText("Read sometime");
  await expect(page.locator(".planSlot")).toContainText("Unscheduled");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await context.setOffline(true);
  await page.reload();
  await button(page, "Inbox").click();
  await proposal(page, "Seminar")
    .getByRole("button", { name: "Reject", exact: true })
    .click();
  await expect(proposal(page, "Seminar")).toHaveCount(0);
  await page.locator(".planSlot").click();
  await sheet(page).getByLabel("Task title").fill("My version");
  const other = await context.newPage();
  await open(other, "Inbox");
  await other.locator(".planSlot").click();
  await sheet(other).getByLabel("Task title").fill("Updated in another tab");
  await button(other, "Save changes").click();
  await expect(other.locator(".planSlot")).toContainText(
    "Updated in another tab",
  );
  await expect(sheet(page)).toContainText("changed");
  await expect(button(page, "Save changes")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".planSlot")).toContainText(
    "Updated in another tab",
  );
});
