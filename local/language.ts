import { request, type IncomingMessage, type ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { z } from "zod";
import {
  checkedSpans,
  completion,
  languageHeader,
  languageInput,
  languagePath,
} from "../src/provider.ts";

const endpoints = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const resultSchema = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.literal("stop"),
      message: z.object({
        role: z.literal("assistant"),
        content: z.string().max(16384),
        tool_calls: z.never().optional(),
        function_call: z.never().optional(),
      }),
    }),
  ]),
});

export function decodeCompletion(text: string, value: unknown) {
  const {
    choices: [choice],
  } = resultSchema.parse(value);
  return checkedSpans(text, JSON.parse(choice.message.content));
}

// No fetch redirects, inherited proxy settings, auth headers, or URL from the UI.
function inferLocal(text: string): Promise<unknown> {
  const payload = Buffer.from(JSON.stringify(completion(text, false)));
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: 8199,
        path: "/v1/chat/completions",
        method: "POST",
        agent: false,
        signal: AbortSignal.timeout(19000),
        headers: {
          "Content-Type": "application/json",
          "Content-Length": payload.length,
        },
      },
      async (reply) => {
        try {
          if (
            reply.statusCode !== 200 ||
            !/^application\/json\b/i.test(reply.headers["content-type"] ?? "")
          )
            throw Error();
          resolve(await readJSON(reply, 65_536));
        } catch {
          reply.destroy();
          reject(Error());
        }
      },
    );
    req.on("error", () => reject(Error()));
    req.end(payload);
  });
}

async function readJSON(input: IncomingMessage, cap: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of input) {
    size += chunk.length;
    if (size > cap) throw Error();
    chunks.push(chunk);
  }
  if (
    input.headers["content-length"] &&
    size !== Number(input.headers["content-length"])
  )
    throw Error();
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      Buffer.concat(chunks, size),
    ),
  ) as unknown;
}

export function languageHandler(
  enabled: boolean,
  infer: (text: string) => Promise<unknown> = inferLocal,
) {
  let busy = false;
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    if (req.url !== languagePath) return next();
    const { headers, socket } = req;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("X-Content-Type-Options", "nosniff");
    function finish(status: number, body?: string) {
      if (res.destroyed || res.writableEnded) return;
      res.statusCode = status;
      res.end(body);
    }
    if (!enabled) return finish(503);
    if (
      req.method !== "POST" ||
      !endpoints.has(socket.remoteAddress ?? "") ||
      !endpoints.has(socket.localAddress ?? "") ||
      !["127.0.0.1", "localhost"].some(
        (host) => headers.host === host + ":" + socket.localPort,
      ) ||
      headers.origin !== "http://" + headers.host ||
      (headers["sec-fetch-site"] &&
        headers["sec-fetch-site"] !== "same-origin") ||
      headers[languageHeader] !== "extract-v1" ||
      headers.cookie ||
      headers.authorization ||
      headers["proxy-authorization"] ||
      headers["transfer-encoding"] ||
      headers["content-encoding"] ||
      headers["content-type"] !== "application/json"
    )
      return finish(403);
    const length = Number(headers["content-length"]);
    if (!Number.isSafeInteger(length) || length <= 0 || length > 10240)
      return finish(413);
    if (busy) return finish(429);
    busy = true;
    const timer = setTimeout(() => req.destroy(), 2_000);
    try {
      let text: string;
      try {
        text = languageInput.parse(await readJSON(req, length)).text;
      } catch {
        return finish(400);
      } finally {
        clearTimeout(timer);
      }
      if (res.destroyed) return;
      const parts = decodeCompletion(text, await infer(text));
      finish(200, JSON.stringify({ parts }));
    } catch {
      // Do not forward validation diagnostics, local runtime errors or prompts.
      finish(502);
    } finally {
      busy = false;
    }
  };
}

export function languagePlugin(): Plugin {
  return {
    name: "dhavin-local-language",
    configurePreviewServer(server) {
      server.middlewares.use(languageHandler(process.env.DHAVIN_LLM === "1"));
    },
  };
}
