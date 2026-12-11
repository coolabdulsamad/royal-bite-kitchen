import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "fs";
import path from "path";

type App = Hono<{ Bindings: HttpBindings }>;

export function serveStaticFiles(app: App) {
  const distPath = path.resolve(import.meta.dirname, "../dist/public");

  // Android App Links (TWA) — must be served as JSON; dotfolders can be
  // skipped by static middleware, so serve it explicitly.
  app.get("/.well-known/assetlinks.json", (c) => {
    const file = path.resolve(distPath, ".well-known/assetlinks.json");
    if (!fs.existsSync(file)) return c.json({ error: "Not Found" }, 404);
    return c.body(fs.readFileSync(file), 200, {
      "Content-Type": "application/json",
    });
  });

  app.use("*", serveStatic({ root: "./dist/public" }));

  app.notFound((c) => {
    const accept = c.req.header("accept") ?? "";
    if (!accept.includes("text/html")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const indexPath = path.resolve(distPath, "index.html");
    const content = fs.readFileSync(indexPath, "utf-8");
    return c.html(content);
  });
}
