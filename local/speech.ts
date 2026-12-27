import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { basename, isAbsolute, resolve } from "node:path";
import type { Plugin } from "vite";

function local(request: IncomingMessage) {
  const { headers, socket } = request;
  const addresses = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
  return (
    addresses.includes(socket.remoteAddress ?? "") &&
    addresses.includes(socket.localAddress ?? "") &&
    ["127.0.0.1", "localhost"].some(
      (name) => headers.host === name + ":" + socket.localPort,
    ) &&
    headers.origin === "http://" + headers.host &&
    (!headers["sec-fetch-site"] || headers["sec-fetch-site"] === "same-origin")
  );
}

// This plugin is imported by Vite config only, never by the client bundle.
export function speechPlugin(): Plugin {
  return {
    name: "dhavin-local-speech",
    configurePreviewServer(server) {
      const exe = process.env.DHAVIN_PYTHON;
      const script = resolve(server.config.root, "local", "transcribe.py");
      let busy = false;
      server.middlewares.use((req, res, next) => {
        if (req.url !== "/__local/speech") return next();
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "application/json");
        res.setHeader("X-Content-Type-Options", "nosniff");
        function reply(code: number, text?: string) {
          if (res.writableEnded || res.destroyed) return;
          res.statusCode = code;
          res.end(text ? JSON.stringify({ text }) : undefined);
        }
        if (req.method !== "POST" || !local(req)) return reply(403);
        if (
          !exe ||
          !isAbsolute(exe) ||
          exe.startsWith("\\\\") ||
          !/^python(?:3(?:\.\d+)?)?(?:\.exe)?$/i.test(basename(exe)) ||
          !existsSync(exe)
        )
          return reply(503);
        const header = req.headers["x-dhavin-speech"];
        if (
          header === "check" &&
          !Number(req.headers["content-length"] ?? 0) &&
          !req.headers["transfer-encoding"]
        )
          return reply(204);
        if (
          header !== "1" ||
          !/^audio\/webm(?:;\s*codecs=opus)?$/i.test(
            req.headers["content-type"] ?? "",
          )
        )
          return reply(415);
        const length = Number(req.headers["content-length"]);
        if (!Number.isSafeInteger(length) || length < 4 || length > 1048576)
          return reply(413);
        if (busy) return reply(429);
        busy = true;
        let child: ChildProcess | undefined;
        let finished = false;
        function finish(code: number, text?: string) {
          if (finished) return;
          finished = true;
          clearTimeout(deadline);
          if (child && child.exitCode === null) child.kill();
          busy = false;
          reply(code, text);
        }
        const deadline = setTimeout(() => finish(504), 45000);
        res.once("close", () => finish(499));
        req.once("error", () => finish(400));
        const bytes = Buffer.alloc(length);
        let size = 0;
        req.on("data", (block: Buffer) => {
          if (finished) return;
          if (size + block.length > length) return finish(413);
          size += block.copy(bytes, size);
        });
        req.once("end", () => {
          if (finished) return;
          if (
            size !== length ||
            bytes.readUInt32BE(0) !== 0x1a45dfa3 ||
            !bytes.subarray(0, 128).includes("webm")
          )
            return finish(400);
          // Only clip bytes come from the browser. No shell, paths, flags or
          // model choice from the request. Don't inherit credentials.
          const env: NodeJS.ProcessEnv = {};
          for (const key of [
            "SystemRoot",
            "USERPROFILE",
            "APPDATA",
            "LOCALAPPDATA",
            "TEMP",
            "TMP",
            "HOME",
            "WINDIR",
          ])
            if (process.env[key]) env[key] = process.env[key];
          try {
            const worker = spawn(
              exe,
              ["-B", "-E", "-P", "-X", "utf8", script],
              {
                env,
                windowsHide: true,
                stdio: ["pipe", "pipe", "ignore"],
              },
            );
            child = worker;
            let output = "";
            worker.on("error", () => finish(503));
            worker.stdin.on("error", () => finish(422));
            worker.stdout.setEncoding("utf8");
            worker.stdout.on("data", (value: string) => {
              output += value;
              if (output.length > 65536) finish(422);
            });
            worker.once("close", (code) => {
              if (finished) return;
              if (code === 0) {
                try {
                  const text: unknown = JSON.parse(output).text;
                  if (
                    typeof text === "string" &&
                    text.trim() &&
                    text.length <= 8000
                  )
                    return finish(200, text.trim());
                } catch {
                  /* Never forward parser output. */
                }
              }
              finish(422);
            });
            worker.stdin.end(bytes);
          } catch {
            finish(503);
          }
        });
      });
    },
  };
}
