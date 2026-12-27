import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  localProvider,
  languagePath,
  languageHeader,
  completion,
  checkedSpans,
} from "../src/provider";
import { languageHandler, decodeCompletion } from "../local/language";

const text = "Did push yesterday and felt tired";
const parts = [
  { kind: "Workout", text: "Did push yesterday" },
  { kind: "Reflection", text: "felt tired" },
];
const response = (content: unknown) => ({
  choices: [
    {
      finish_reason: "stop",
      message: { role: "assistant", content: JSON.stringify(content) },
    },
  ],
});
beforeEach(() => {
  vi.stubGlobal("location", new URL("http://127.0.0.1:4173/"));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("never sends a request from a non-loopback page, even when a model is requested", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("location", new URL("https://example.invalid/"));
  await expect(localProvider.extract(text)).rejects.toThrow(/AI unavailable/);
  expect(fetch).not.toHaveBeenCalled();
});

it("only submits selected text to the same-origin opt-in classifier", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ parts }));
  vi.stubGlobal("fetch", fetch);
  expect(await localProvider.extract(text)).toEqual(parts);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledWith(
    languagePath,
    expect.objectContaining({
      method: "POST",
      redirect: "error",
      credentials: "omit",
      mode: "same-origin",
      headers: expect.objectContaining({ [languageHeader]: "extract-v1" }),
      body: JSON.stringify({ text }),
    }),
  );
  const request = completion(text, false);
  expect(request.messages).toHaveLength(2);
  expect(request.messages[1]).toEqual({ role: "user", content: text });
  expect(request.response_format.type).toBe("json_schema");
  expect(request).not.toHaveProperty("tools");
});

it("fails closed on an unavailable, truncated or oversized local reply", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(Error("not connected"))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response("X".repeat(70000)))
    .mockResolvedValueOnce(
      Response.json({ parts: [{ kind: "Note", text: "not in source" }] }),
    );
  vi.stubGlobal("fetch", fetch);
  for (const input of ["", "a".repeat(1537), text, text, text, text])
    await expect(localProvider.extract(input)).rejects.toThrow(
      /AI unavailable/,
    );
  expect(fetch).toHaveBeenCalledTimes(4);
});

it("requires a closed schema and exact ordered spans, including negation", () => {
  expect(decodeCompletion(text, response({ parts }))).toEqual(parts);
  expect(() =>
    checkedSpans("I did not run", {
      parts: [{ kind: "Workout", text: "run" }],
    }),
  ).toThrow();
  expect(() =>
    checkedSpans("sandwich", {
      parts: [
        { kind: "Meal", text: "s" },
        { kind: "Task", text: "wich" },
      ],
    }),
  ).toThrow();
  for (const candidate of [
    { parts: [...parts].reverse() },
    { parts: [] },
    { parts: [parts[0], parts[0]] },
    { parts: [{ kind: "Schedule", text }] },
    { parts: [{ kind: "Meal", text, write: true }] },
    { parts, records: [] },
    { parts: [{ kind: "Note", text: "Did push tomorrow" }] },
  ])
    expect(() => checkedSpans(text, candidate)).toThrow();
  const tool = response({ parts });
  Object.assign(tool.choices[0].message, { tool_calls: [{}] });
  expect(() => decodeCompletion(text, tool)).toThrow();
  const truncated = response({ parts });
  truncated.choices[0].finish_reason = "length";
  expect(() => decodeCompletion(text, truncated)).toThrow();
});

async function post(
  enabled: boolean,
  headers: Record<string, string> = {},
  payload: unknown = { text },
  peer = "127.0.0.1",
) {
  const body = Buffer.from(JSON.stringify(payload));
  const request = Object.assign(Readable.from([body]), {
    url: languagePath,
    method: "POST",
    socket: { remoteAddress: peer, localAddress: "127.0.0.1", localPort: 4173 },
    headers: {
      host: "127.0.0.1:4173",
      origin: "http://127.0.0.1:4173",
      [languageHeader]: "extract-v1",
      "content-type": "application/json",
      "content-length": String(body.length),
      ...headers,
    },
  });
  const result = { statusCode: 0, setHeader: vi.fn(), end: vi.fn() };
  const infer = vi.fn().mockResolvedValue(response({ parts }));
  await languageHandler(enabled, infer)(
    request as unknown as IncomingMessage,
    result as unknown as ServerResponse,
    vi.fn(),
  );
  return { result, infer };
}
it("requires an enabled loopback preview, JSON, an exact origin, a specific header and one short field", async () => {
  for (const call of [
    post(false),
    post(true, { origin: "https://elsewhere.test" }),
    post(true, { host: "example.test", origin: "http://example.test" }),
    post(true, { [languageHeader]: "" }),
    post(true, { "content-type": "text/plain" }),
    post(true, {}, { text, endpoint: "https://example.test" }),
    post(true, {}, { text: "x".repeat(15000) }),
    post(true, {}, { text }, "192.0.2.100"),
    post(true, { cookie: "fake" }),
    post(true, { authorization: "fake" }),
    post(true, { "sec-fetch-site": "cross-site" }),
    post(true, { "content-length": "1" }),
    post(true, { host: "localhost:4174", origin: "http://localhost:4174" }),
  ]) {
    const { result, infer } = await call;
    expect(infer).not.toHaveBeenCalled();
    expect(result.statusCode).toBeGreaterThanOrEqual(400);
  }
  const { result, infer } = await post(true);
  expect(infer).toHaveBeenCalledWith(text);
  expect(result.statusCode).toBe(200);
  expect(result.end).toHaveBeenCalledWith(JSON.stringify({ parts }));
  expect(result.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
});
