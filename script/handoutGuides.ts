import path from "node:path";
import type { Plugin } from "vite";
import { guides, exampleLink, type Guide } from "../shared/discovery";
import { SITE_URL, DISCLAIMER_SHORT } from "../shared/legalCopy";
import { escapeHtml as esc, SITE_NAME } from "../shared/shareMeta";
import { copy } from "./guideCopy";

const links = (current?: Guide) => guides.filter(g => g !== current)
  .map(g => `<a href="/${g.slug}">${esc(g.label)}</a>`).join(" ");

export function renderGuide(g: Guide, script: string) {
  const c = copy[g.id];
  const title = esc(c.title + " | " + SITE_NAME);
  const description = esc(c.description);
  const url = SITE_URL + "/" + g.slug;
  const preview = SITE_URL + "/guides/" + g.id + "-social.jpg";
  const sample = "/guides/" + g.id + ".webp";
  const alt = esc(c.alt);
  const idea = `<aside>
    <h2>${esc(c.prompt)}</h2>
    <p>${esc(c.hook)}</p>
    ${g.id === "session" ? '<a class="session" href="/#/session">Open Run session</a>' : ""}
  </aside>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/press.svg" type="image/svg+xml">
  <meta name="theme-color" content="#0a0e16">
  <meta name="referrer" content="strict-origin">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${preview}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${alt}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${preview}">
  <meta name="twitter:image:alt" content="${alt}">
  <link rel="stylesheet" href="/fonts/fonts.css">
  <link rel="stylesheet" href="/guide.css">
  <script type="module" src="${esc(script)}"></script>
</head>
<body data-guide="${g.id}">
  <header><div class="wrap">
    <a class="brand" href="/" aria-label="Screamsheet Builder home"><img src="/press.svg" alt="" width="32" height="32">Scream<span>sheet</span></a>
    <a href="/#/new">Start blank</a>
  </div></header>
  <main class="wrap">
    <article>
      <div class="intro">
        <h1>${esc(c.heading)}</h1>
        <p>${esc(c.lead)}</p>
        <a class="edit" data-example href="${exampleLink(g.id, "guide")}">${esc(c.action)}
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 12h16m-7-7 7 7-7 7"/>
          </svg>
        </a>
        <p class="note">Free to edit and export. ${g.id === "session" ? "Live reveals need a GM key." : "No account needed."}</p>
      </div>
      <div class="sample">
        <figure>
          <a href="${sample}" aria-label="Open full-size example: ${alt}">
            <img src="${sample}" width="${c.size[0]}" height="${c.size[1]}" alt="${alt}" fetchpriority="high">
            <span>View full size</span>
          </a>
          <figcaption>${esc(c.caption)}</figcaption>
        </figure>
        ${g.id !== "text" ? idea : ""}
      </div>
      <section>
        <h2>${esc(c.lesson)}</h2>
        <ol>${c.steps.map(step => `<li>${esc(step)}</li>`).join("")}</ol>
        ${g.id === "text" ? idea : ""}
      </section>
    </article>
    <nav aria-label="More handout guides"><h2>More handout guides</h2>${links(g)}</nav>
  </main>
  <footer class="wrap">
    <p>${esc(DISCLAIMER_SHORT)} Screamsheet Generator is unofficial content provided under the Homebrew Content Policy of R. Talsorian Games and is not approved or endorsed by RTG. This content references materials that are the property of R. Talsorian Games and its licensees.</p>
  </footer>
</body></html>`;
}

export function publicFiles(script: string) {
  const urls = ["/", ...guides.map(g => "/" + g.slug)];
  const files = new Map<string, string>();
  files.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(p => `  <url><loc>${SITE_URL}${p}</loc></url>`).join("\n")}
</urlset>
`);
  // Allow /s/ to be fetched so its noindex directive and social tags are visible.
  files.set("robots.txt", `User-agent: *
Allow: /
Disallow: /api/
Disallow: /present/
Disallow: /session/

Sitemap: ${SITE_URL}/sitemap.xml
`);
  for (const g of guides) files.set(g.slug + ".html", renderGuide(g, script));
  return files;
}

/** Vercel invokes Vite directly. The same files are served by both local servers. */
export function handoutGuides(): Plugin {
  let entry: string;
  let client: string;
  return {
    name: "public-handout-guides",
    configResolved(config) {
      if (config.command === "build") client = path.join(config.root, "src/guide.ts");
    },
    transformIndexHtml(html) { return html.replace("<!-- guide-links -->", links()); },
    buildStart() {
      if (client) entry = this.emitFile({ type: "chunk", id: client });
    },
    generateBundle() {
      publicFiles("/" + this.getFileName(entry)).forEach((source, fileName) => {
        this.emitFile({ type: "asset", fileName, source });
      });
    },
    configureServer(server) {
      const files = publicFiles("/src/guide.ts");
      server.middlewares.use((req, res, next) => {
        const key = req.url?.split("?")[0].slice(1) ?? "";
        const html = files.get(key + ".html");
        const content = html ?? files.get(key);
        if (content === undefined) return next();
        const mime = key === "robots.txt" ? "text/plain" : key === "sitemap.xml" ? "application/xml" : "text/html";
        res.setHeader("Content-Type", mime + "; charset=utf-8");
        res.end(req.method === "HEAD" ? undefined : content);
      });
    },
  };
}
