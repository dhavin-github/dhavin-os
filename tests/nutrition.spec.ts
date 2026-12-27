import { expect, test, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const editor = (page: Page) => page.getByRole("dialog");
const totals = (page: Page) =>
  page.getByRole("region", { name: "Nutrition totals" });
async function open(page: Page) {
  await page.goto("/");
  await button(page, "More").click();
  await button(page, "Nutrition").click();
  await expect(button(page, "Add food")).toBeVisible();
}

test("sample shake, independent serving corrections, recipe approval and historical totals", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page);
  await button(page, "Try sample shake").click();
  await expect(editor(page)).toContainText("Synthetic");
  await button(page, "Save recipe").click();
  await button(page, "Log one serving of Usual shake").click();
  await expect(totals(page)).toContainText("120 kcal");
  await button(page, "Adjust serving of Usual shake").click();
  await editor(page).getByLabel("Quantity 2").fill("2");
  await editor(page).getByLabel("Meal date").fill("2024-03-05");
  await button(page, "Save meal").click();
  await expect(totals(page)).toContainText("140 kcal");
  await button(page, "Edit recipe Usual shake").click();
  const approval = page.getByRole("checkbox", { name: /I approve/ });
  await expect(button(page, "Save recipe")).toBeDisabled();
  await approval.check();
  await editor(page).getByLabel("Quantity 2").fill("3");
  await expect(approval).not.toBeChecked();
  await approval.check();
  await button(page, "Save recipe").click();
  await expect(editor(page)).toHaveCount(0);
  await expect(totals(page)).toContainText("140 kcal");
  await open(page);
  await expect(totals(page)).toContainText("120 kcal");
  await page.getByLabel("View meals for").fill("2024-03-05");
  await expect(totals(page)).toContainText("140 kcal");
  await button(page, "Edit meal Usual shake").click();
  await expect(editor(page)).toContainText("Usual shake · v1");
  await editor(page).getByLabel("Servings eaten").fill("0.5");
  await button(page, "Save meal").click();
  await expect(totals(page)).toContainText("70 kcal");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("a brand label, measured katori, saved meal and unknown nutrients survive a reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  await button(page, "Add food").press("Enter");
  const modal = editor(page);
  await modal.getByLabel("Food name").fill("Example grain");
  await modal.getByLabel("Brand").fill("Demo");
  await modal.getByLabel("Preparation").selectOption("Cooked");
  await modal.getByLabel("Source").fill("Synthetic test label");
  await modal.getByLabel("Label amount").fill("50");
  await modal.getByLabel("Portion name").fill("katori");
  await modal.getByLabel("Portion size").fill("100");
  await modal.getByLabel("Energy (kcal)").fill("80");
  await modal.getByLabel("Fat (g)", { exact: true }).fill("0");
  await button(page, "Save food").click();
  await expect(button(page, "Edit food Example grain")).toBeVisible();
  await button(page, "New recipe").click();
  await modal.getByLabel("Recipe name").fill("Test combo");
  await modal.getByLabel("Save as").selectOption("Saved meal");
  await modal.getByLabel("Add ingredient").selectOption({ index: 1 });
  await expect(modal).toContainText("katori");
  await expect(modal).toContainText("160 kcal");
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  await button(page, "Save recipe").click();
  await button(page, "Log one serving of Test combo").click();
  await expect(totals(page)).toContainText("160 kcal");
  await open(page);
  await expect(totals(page)).toContainText("160 kcal");
  await expect(totals(page)).toContainText("Unknown");
  await expect(totals(page)).toContainText("0 g");
});
