import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile, readdir } from "node:fs/promises";
import { extname, join, sep } from "node:path";

// Serve only the static production outputs on a disposable loopback origin.
// Change the shell title and its Workbox revision in memory, never on disk.
test("a waiting service worker preserves the active client and updates after closing it", async ({
  page,
  context,
}) => {
  const files = new Map<string, Buffer>();
  for (const file of await readdir("dist", {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    files.set("/" + path.slice(5).split(sep).join("/"), await readFile(path));
  }
  const types: Record<string, string> = {
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".html": "text/html",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".webmanifest": "application/manifest+json",
  };
  let upgrade = false;
  const server = createServer((req, res) => {
    const path = req.url?.split("?")[0] || "/";
    const key = path === "/" ? "/index.html" : path;
    let body = files.get(key);
    if (!body || req.method !== "GET") {
      res.writeHead(404).end();
      return;
    }
    if (upgrade && key === "/index.html")
      body = Buffer.from(
        body
          .toString()
          .replace("<title>Dhavin OS</title>", "<title>Updated shell</title>"),
      );
    if (upgrade && key === "/sw.js")
      body = Buffer.from(
        body
          .toString()
          .replace(/(url:"index.html",revision:")[^"]+/, "$1updated-shell"),
      );
    res.writeHead(200, {
      "Content-Type": types[extname(key)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Loopback preview unavailable");
    const url = "http://127.0.0.1:" + address.port + "/";
    await page.goto(url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true);
    const input = page.getByLabel("Capture an entry");
    await input.fill("Note: Synthetic update test");
    await input.press("Enter");
    await expect(page.locator(".entry")).toContainText("Synthetic update test");
    await input.fill("Draft stays in the active client");
    upgrade = true;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await navigator.serviceWorker.ready).waiting?.state,
        ),
      )
      .toBe("installed");
    await expect(page).toHaveTitle("Dhavin OS");
    await expect(input).toHaveValue("Draft stays in the active client");
    await page.close();
    const next = await context.newPage();
    await context.setOffline(true);
    await next.goto(url);
    await expect(next).toHaveTitle("Updated shell");
    await expect(next.locator(".entry")).toContainText("Synthetic update test");
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
