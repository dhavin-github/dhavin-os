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
  await button("Use transcript").click();
  await expect(page.getByLabel("Capture an entry")).toHaveValue(actual);
  await expect(page.locator(".entry")).toHaveCount(0);
  console.log(
    "Exact synthetic match; transcript transferred without recording a journal entry.",
  );
} finally {
  await browser.close();
}
