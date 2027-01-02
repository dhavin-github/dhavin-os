import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

// Never let these tests use a microphone. Assert what crosses both boundaries:
// the browser track and the laptop endpoint.
async function setup(
  page: Page,
  permission: "allow" | "deny" | "pending" = "allow",
  available = true,
) {
  await page.addInitScript((mode) => {
    const state = { requests: 0, releases: 0, grant: () => {} };
    Object.assign(window, { syntheticVoice: state });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        async getUserMedia() {
          state.requests++;
          if (mode === "deny")
            throw new DOMException("blocked", "NotAllowedError");
          if (mode === "pending")
            await new Promise<void>((resolve) => {
              state.grant = resolve;
            });
          return {
            getTracks: () => [
              {
                stop() {
                  state.releases++;
                },
              },
            ],
          };
        },
      },
    });
    class FakeRecorder extends EventTarget {
      static isTypeSupported() {
        return true;
      }
      state = "inactive";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        queueMicrotask(() => {
          this.ondataavailable?.({ data: new Blob(["synthetic clip"]) });
          this.onstop?.();
        });
      }
    }
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: FakeRecorder,
    });
  }, permission);
  const uploads: string[] = [];
  await page.route("**/__local/speech", async (route) => {
    const request = route.request();
    if (request.headers()["x-dhavin-speech"] === "check") {
      expect(request.postDataBuffer()?.length ?? 0).toBe(0);
      return route.fulfill({ status: available ? 204 : 503 });
    }
    expect(request.method()).toBe("POST");
    expect(request.headers()["x-dhavin-speech"]).toBe("1");
    expect(request.headers()["content-type"]).toBe("audio/webm;codecs=opus");
    uploads.push(request.postDataBuffer()?.toString() ?? "");
    return route.fulfill({ json: { text: "Note: A synthetic walk" } });
  });
  await page.goto("/");
  await button(page, "Voice input").click();
  return uploads;
}

function counts(page: Page) {
  return page.evaluate(() => {
    const mock = (
      window as unknown as {
        syntheticVoice: { requests: number; releases: number };
      }
    ).syntheticVoice;
    return [mock.requests, mock.releases];
  });
}

test("approved transcript opens editable assistant review, not an automatic save or model request", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && !r.url().endsWith("/__local/speech"))
      posts.push(r.url());
  });
  const uploads = await setup(page);
  await button(page, "Close").click();
  const composer = page.getByLabel("Capture an entry");
  await composer.fill("A separate draft");
  await button(page, "Voice input").click();
  await button(page, "Start recording").click();
  await button(page, "Stop").click();
  await button(page, "Transcribe on laptop").click();
  const transcript = page.getByLabel("Transcript", { exact: true });
  await expect(transcript).toHaveValue("Note: A synthetic walk");
  await transcript.fill("Finished a push workout, felt tired today");
  await button(page, "Review with assistant").click();
  await expect(page.locator(".intent strong")).toHaveText([
    "Workout",
    "Reflection",
  ]);
  await button(page, "Close").click();
  await expect(composer).toHaveValue("A separate draft");
  await expect(page.locator(".entry")).toHaveCount(0);
  expect(uploads).toHaveLength(1);
  expect(posts).toEqual([]);
});

test("voice cancellation and dismissal release tracks and send no audio", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const uploads = await setup(page);
  await expect(button(page, "Start recording")).toBeVisible();
  expect(await counts(page)).toEqual([0, 0]);
  await button(page, "Start recording").press("Enter");
  await expect(page.getByRole("status")).toContainText("Recording");
  await button(page, "Cancel").click();
  await expect.poll(() => counts(page)).toEqual([1, 1]);
  await button(page, "Start recording").click();
  await button(page, "Stop").click();
  await expect(button(page, "Transcribe on laptop")).toBeVisible();
  await button(page, "Cancel").click();
  await expect.poll(() => counts(page)).toEqual([2, 2]);
  await button(page, "Start recording").click();
  await expect(button(page, "Stop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => counts(page)).toEqual([3, 3]);
  expect(uploads).toEqual([]);
  await expect(page.getByLabel("Capture an entry")).toHaveValue("");
});

test("a delayed permission grant after closing is discarded", async ({
  page,
}) => {
  const uploads = await setup(page, "pending");
  await button(page, "Start recording").click();
  await expect.poll(() => counts(page)).toEqual([1, 0]);
  await button(page, "Close").click();
  await page.evaluate(() =>
    (
      window as unknown as { syntheticVoice: { grant: () => void } }
    ).syntheticVoice.grant(),
  );
  await expect.poll(() => counts(page)).toEqual([1, 1]);
  expect(uploads).toEqual([]);
});

test("the recording limit turns the microphone off, but never submits a clip", async ({
  page,
}) => {
  await page.clock.install();
  const uploads = await setup(page);
  await button(page, "Start recording").click();
  await expect(button(page, "Stop")).toBeVisible();
  await page.clock.fastForward(30000);
  await expect(button(page, "Transcribe on laptop")).toBeVisible();
  expect(await counts(page)).toEqual([1, 1]);
  expect(uploads).toEqual([]);
});

test("offline laptop service does not request microphone permission", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "onLine", { value: false }),
  );
  const uploads = await setup(page, "allow", false);
  await expect(page.getByRole("alert")).toContainText("Offline");
  await expect(button(page, "Start recording")).toHaveCount(0);
  expect(await counts(page)).toEqual([0, 0]);
  expect(uploads).toEqual([]);
});

test("voice denial and unavailable transcription leave manual entry intact", async ({
  page,
}) => {
  await setup(page, "deny");
  await button(page, "Start recording").click();
  await expect(page.getByRole("alert")).toContainText("permission");
  expect(await counts(page)).toEqual([1, 0]);
  await button(page, "Close").click();
  const input = page.getByLabel("Capture an entry");
  await input.fill("Keep this draft");
  await page.route("**/__local/speech", (route) =>
    route.fulfill({ status: 503 }),
  );
  await button(page, "Voice input").click();
  await expect(page.getByRole("alert")).toContainText("unavailable");
  await expect(button(page, "Start recording")).toHaveCount(0);
  await button(page, "Close").click();
  await expect(input).toHaveValue("Keep this draft");
  expect(await counts(page)).toEqual([1, 0]);
});

test("cancelling an in-flight transcription discards the response", async ({
  page,
}) => {
  await setup(page);
  await button(page, "Start recording").click();
  await button(page, "Stop").click();
  await expect(button(page, "Transcribe on laptop")).toBeVisible();
  let release!: () => void;
  const pending = new Promise<void>((done) => (release = done));
  const arrived = page.waitForRequest("**/__local/speech");
  await page.route("**/__local/speech", async (r) => {
    await pending;
    await r.fulfill({ json: { text: "Late answer" } });
  });
  const cancelled = page.waitForEvent("requestfailed", (r) =>
    r.url().endsWith("/__local/speech"),
  );
  await button(page, "Transcribe on laptop").click();
  await arrived;
  await button(page, "Cancel").click();
  release();
  await cancelled;
  await expect(button(page, "Start recording")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Transcript" })).toHaveCount(
    0,
  );
  await button(page, "Close").click();
  await expect(page.getByLabel("Capture an entry")).toHaveValue("");
  expect(await counts(page)).toEqual([1, 1]);
});

test("dictation requires explicit local transcription, editing and a separate submission", async ({
  page,
}) => {
  const uploads = await setup(page);
  await button(page, "Start recording").click();
  await button(page, "Stop").click();
  await expect(button(page, "Transcribe on laptop")).toBeVisible();
  expect(await counts(page)).toEqual([1, 1]);
  expect(uploads).toEqual([]);
  await button(page, "Transcribe on laptop").click();
  const transcript = page.getByLabel("Transcript", { exact: true });
  await expect(transcript).toHaveValue("Note: A synthetic walk");
  expect(uploads).toEqual(["synthetic clip"]);
  await transcript.fill("Note: Reviewed wording");
  await button(page, "Use transcript").click();
  await expect(page.getByLabel("Capture an entry")).toHaveValue(
    "Note: Reviewed wording",
  );
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Capture an entry")).toHaveValue("");
});
