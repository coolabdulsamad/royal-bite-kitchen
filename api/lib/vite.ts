import type { Context, Hono } from "hono";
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

  // Entry page for the staff "Royal Bite POS" APK build (PWABuilder points
  // here): same SPA, but served with the POS manifest so the package starts
  // on the staff login screen instead of the customer shop.
  const posIndex = (c: Context) => {
    const indexPath = path.resolve(distPath, "index.html");
    let content = fs.readFileSync(indexPath, "utf-8");
    content = content
      .replace("/manifest.webmanifest", "/manifest-pos.webmanifest")
      .replace("<title>Royal Bite Kitchen</title>", "<title>Royal Bite POS</title>");
    return c.html(content);
  };
  app.get("/app/pos", posIndex);
  app.get("/app/pos/", posIndex);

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
