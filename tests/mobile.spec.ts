import { expect, test, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 360, height: 780 },
});

for (const width of [320, 360, 390, 768, 1366]) {
  test(
    "main profile navigation and touch targets " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 780 });
      await page.goto("/");
      for (const tab of [
        "Today",
        "History",
        "Memory",
        "Week",
        "Inbox",
        "Nutrition",
        "Habits",
      ]) {
        if (["Nutrition", "Habits"].includes(tab))
          await button(page, "More").tap();
        await button(page, tab).tap();
        await expect(button(page, "Assistant")).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          tab,
        ).toBeLessThanOrEqual(width);
        const small = await page
          .locator(
            "nav button:visible,.composer button:visible,.tools button:visible",
          )
          .evaluateAll((nodes) =>
            nodes
              .filter((n) => {
                const r = n.getBoundingClientRect();
                return (
                  r.width < 44 ||
                  r.height < 44 ||
                  r.right > innerWidth ||
                  r.left < 0
                );
              })
              .map((n) => n.getAttribute("aria-label") || n.textContent),
          );
        expect(small, tab).toEqual([]);
        if (width === 360 && tab === "Today") {
          await page.screenshot({ path: info.outputPath("today.png") });
          const audit = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          expect(
            audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          ).toEqual([]);
        }
      }
      await button(page, "Assistant").tap();
      await expect(
        page.getByRole("textbox", { name: "Message" }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(button(page, "Assistant")).toBeFocused();
    },
  );
}

test("install metadata, actual icon dimensions, resized soft-keyboard viewport and offline navigation", async ({
  page,
  context,
}) => {
  const response = await page.goto("/");
  expect(response?.headers()["permissions-policy"]).toContain(
    "microphone=(self)",
  );
  const metadata = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    )!;
    const manifest = await (await fetch(link.href)).json();
    const sizes = await Promise.all(
      manifest.icons.map(async (icon: { src: string }) => {
        const img = new Image();
        img.src = icon.src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }),
    );
    await navigator.serviceWorker.ready;
    return {
      manifest,
      sizes,
      viewport: document
        .querySelector("meta[name=viewport]")
        ?.getAttribute("content"),
    };
  });
  expect(metadata.manifest).toMatchObject({
    id: "/",
    start_url: "/",
    scope: "/",
    name: "Dhavin OS",
    display: "standalone",
  });
  expect(metadata.sizes).toEqual([
    [192, 192],
    [512, 512],
  ]);
  expect(metadata.viewport).toContain("viewport-fit=cover");
  expect(metadata.viewport).toContain("interactive-widget=resizes-content");
  await context.setOffline(true);
  await page.reload();
  await button(page, "Assistant").tap();
  const draft = page.getByRole("textbox", { name: "Message" });
  await draft.tap();
  await page.setViewportSize({ width: 360, height: 385 });
  await draft.fill("Felt calm today");
  await draft.press("Enter");
  await button(page, "Record reflection").tap();
  await expect(page.locator(".intent")).toContainText("Recorded");
  await button(page, "Close").tap();
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.locator(".entry")).toContainText("calm");
  await button(page, "More").tap();
  await button(page, "Nutrition").tap();
  await expect(button(page, "Add food")).toBeVisible();
  await button(page, "Week").tap();
  await expect(page.locator(".planDay")).toHaveCount(7);
  await button(page, "Today").tap();
  await button(page, "Voice input").tap();
  await expect(page.getByRole("alert")).toContainText("Offline");
});
