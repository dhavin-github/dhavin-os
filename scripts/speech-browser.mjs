// Optional Windows integration test. The only input is synthetic speech
// supplied by speech-check.ps1 through stdin. No device or saved profile.
import { chromium, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const wav = readFileSync(0, "ascii").trim();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-fake-device-for-media-stream"],
});
try {
  const origin = "http://127.0.0.1:4173";
  const page = await browser.newPage({
    serviceWorkers: "block",
    permissions: [],
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  await page.addInitScript((audio) => {
    // Keep Chrome's real MediaRecorder and Opus encoder; replace only the input.
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const ctx = new AudioContext();
        await ctx.resume();
        const stream = ctx.createMediaStreamDestination();
        const source = ctx.createBufferSource();
        source.buffer = await ctx.decodeAudioData(
          Uint8Array.from(atob(audio), (x) => x.charCodeAt(0)).buffer,
        );
        source.connect(stream);
        window.playSyntheticClip = () =>
          new Promise((resolve) => {
            source.onended = () => resolve(true);
            source.start();
          });
        return stream.stream;
      },
    });
  }, wav);
  await page.goto(origin + "/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  // With the private preview, also exercise the real consent and inference
  // path in an empty encrypted profile, without touching a user's journal.
  const integrated = process.env.DHAVIN_TEST_MEMORY === "1";
  const password = "synthetic-only-vault-passphrase";
  if (integrated) {
    await button("Data and privacy settings").click();
    await button("Enable vault").click();
    await page.getByLabel("Vault password", { exact: true }).fill(password);
    await page.getByLabel("Confirm vault password").fill(password);
    await button("Create encrypted vault").click();
    await expect(button("Unlock")).toBeVisible();
    await page.getByLabel("Vault password", { exact: true }).fill(password);
    await button("Unlock").click();
    await button("Set up memory").click();
    await page.getByLabel("Current focus").fill("Finish the atlas");
    await page
      .getByLabel("Background notes")
      .fill("Not approved synthetic example");
    await button("Review entries").click();
    const item = page
      .locator(".proposal")
      .filter({ hasText: "Finish the atlas" });
    await item.getByRole("button", { name: "Edit details" }).click();
    await item.getByLabel("Verification").selectOption("Confirmed");
    await item.getByRole("button", { name: "Finish editing" }).click();
    await button("Save 2 entries").click();
    await expect(page.getByRole("status")).toHaveText("Starting entries saved");
    await button("Dismiss").click();
    await button("Today").click();
  }
  await button("Voice input").click();
  await button("Start recording").click();
  await expect(button("Stop")).toBeVisible();
  await page.evaluate(() => window.playSyntheticClip());
  await button("Stop").click();
  const response = page.waitForResponse(origin + "/__local/speech", {
    timeout: 52000,
  });
  const start = performance.now();
  await button("Transcribe on laptop").click();
  expect((await response).status()).toBe(200);
  const field = page.getByRole("textbox", { name: "Transcript" });
  await expect(field).toBeVisible();
  const actual = await field.inputValue();
  console.log(
    "Chrome recording to editable transcript:",
    Math.round(performance.now() - start),
    "ms",
  );
  expect(actual).toBe(
    "I finished a push workout today and took a walk after lunch.",
  );
  if (integrated) {
    const question = "What should I focus on?";
    await field.fill(question);
    await button("Review with assistant").click();
    await button("Ask memories").click();
    await expect(page.getByLabel("Memory question")).toHaveValue(question);
    await expect(page.getByRole("dialog")).not.toContainText(
      "Not approved synthetic example",
    );
    await page.getByRole("checkbox", { name: /Current focus/ }).check();
    const answer = page.waitForResponse(origin + "/__local/conversation");
    await button("Ask Qwen").click();
    const reply = await answer;
    expect(reply.status()).toBe(200);
    expect(reply.request().postDataJSON().memories).toHaveLength(1);
    expect(reply.request().postData()).not.toMatch(
      /Not approved|synthetic-only|push workout/,
    );
    await expect(page.locator(".memoryAnswer")).toContainText(
      "Finish the atlas” [M1]",
    );
    await expect(page.getByRole("dialog")).toContainText(
      "Qwen selected sources",
    );
    await button("Close").click();
    await button("Lock vault").click();
    await expect(button("Unlock")).toBeVisible();
    console.log(
      "Exact synthetic transcript, edited question, checked citation via Qwen, vault relocked.",
    );
  } else {
    await button("Use transcript").click();
    await expect(page.getByLabel("Capture an entry")).toHaveValue(actual);
    await expect(page.locator(".entry")).toHaveCount(0);
    console.log(
      "Exact synthetic match; transcript transferred without recording a journal entry.",
    );
  }
} finally {
  await browser.close();
}
