// Start only the approved pinned Windows CPU pair. No downloads or secret files.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from "@zip.js/zip.js";
import { preview } from "vite";
import { createServer } from "node:net";
const trial = process.argv[2] === "--trial";
const host = "127.0.0.1",
  port = trial ? 4174 : 4173;
const folder = join(process.env.LOCALAPPDATA, "DhavinOS", "ai");
const runtime = join(folder, "b13723");
const model = join(folder, "qwen2.5-1.5b-instruct-q4_k_m.gguf");
const zip = join(folder, "llama-b13723-bin-win-cpu-x64.zip");
async function verify(path, expected) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  if (digest.digest("hex") !== expected)
    throw Error("Incorrect asset checksum. Not starting.");
}
await verify(
  model,
  "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e",
);
await verify(
  zip,
  "79af08e3ce39df2de79030790e33036a82304c25cabcf662e769d38e23b8b2b2",
);
const archive = new ZipReader(new Uint8ArrayReader(await readFile(zip)), {
  useWebWorkers: false,
});
const entries = await archive.getEntries();
const binaries = (await readdir(runtime)).filter((file) =>
  /\.(dll|exe)$/i.test(file),
);
if (!binaries.includes("llama-server.exe"))
  throw Error("Missing verified server.");
for (const file of binaries) {
  const e = entries.find((e) => e.filename === file);
  if (
    !e ||
    e.directory ||
    !(await readFile(join(runtime, file))).equals(
      await e.getData(new Uint8ArrayWriter()),
    )
  )
    throw Error("Unexpected local binary. Not starting.");
}
await archive.close();
for (const p of [8199, port])
  await new Promise((ok, fail) => {
    const test = createServer();
    test.once("error", fail);
    test.listen(p, host, () => test.close(ok));
  });
const secret = randomBytes(32).toString("hex");
const env = { LLAMA_API_KEY: secret };
for (const name of [
  "SystemRoot",
  "WINDIR",
  "TEMP",
  "TMP",
  "LOCALAPPDATA",
  "USERPROFILE",
])
  if (process.env[name]) env[name] = process.env[name];
const child = spawn(
  join(runtime, "llama-server.exe"),
  [
    "-m",
    model,
    "--host",
    host,
    "--port",
    "8199",
    "--threads",
    "4",
    "--parallel",
    "1",
    "--ctx-size",
    "2048",
    "--n-gpu-layers",
    "0",
    "--offline",
    "--no-webui",
    "--no-slots",
    "--no-cache-prompt",
    "--cache-ram",
    "0",
    "--log-disable",
  ],
  { env, cwd: runtime, stdio: "ignore", windowsHide: true },
);
let closing = false;
const stop = () => {
  closing = true;
  child.kill();
};
process.on("exit", stop);
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"])
  process.once(sig, () => {
    stop();
    process.exit();
  });
child.once("exit", () => {
  if (!closing) {
    delete process.env.DHAVIN_LLM_KEY;
    console.error("Local AI stopped; manual review available.");
  }
});
try {
  const ai = "http://127.0.0.1:8199";
  const deadline = Date.now() + 120000;
  for (;;) {
    if (child.exitCode !== null || Date.now() > deadline)
      throw Error("Model not ready.");
    const ok = await fetch(ai + "/health", {
      signal: AbortSignal.timeout(1500),
    })
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    await delay(200);
  }
  const path = ai + "/v1/models";
  const auth = { Authorization: "Bearer " + secret };
  if (
    (await fetch(path)).status !== 401 ||
    !(await fetch(path, { headers: auth })).ok
  )
    throw Error("Server authentication check failed.");
  process.env.DHAVIN_LLM_KEY = secret;
  process.env.DHAVIN_LLM = "1";
  const app = await preview({
    preview: { host, port, strictPort: true },
    logLevel: "error",
  });
  console.log(
    "Verified CPU runtime · authenticated loopback · http://" +
      host +
      ":" +
      port +
      "/",
  );
  if (trial) {
    try {
      const { trialMemories } = await import("./memory-trial.mjs");
      await trialMemories(port);
    } finally {
      await app.close();
      stop();
    }
  }
} catch (e) {
  stop();
  throw e;
}
