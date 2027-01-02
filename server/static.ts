import express from 'express';
import type { Express } from 'express';
import fs from "node:fs";
import path from "node:path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath, { extensions: ["html"] }));
  // The local production server has no Vercel analytics runtime. Never
  // respond to its script request with the SPA's HTML.
  app.get("/_vercel/insights/script.js", (_req, res) => { res.type("js").send(""); });

  // Editor routes are fragments on /. Missing resources must not become indexable copies.
  app.use((_req, res) => res.status(404).set("X-Robots-Tag", "noindex").type("text").send("Not found"));
}
