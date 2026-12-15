import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { NextFunction, Request, Response, Router, json } from "express";
import rateLimit from "express-rate-limit";

import { getSiteSnapshot, siteBaseUrl, clip, type SiteSnapshot } from "./agentReady.site.js";
import {
  notFoundPage, pageToMarkdown, renderHtml, resolvePage, STATIC_PAGES, telHref,
} from "./agentReady.pages.js";
import { handleRpc, serverCard } from "./agentReady.mcp.js";

// When the two written-out pages were last edited (the dates shown on them).
const TERMS_UPDATED = "2026-12-15";
const PRICING_UPDATED = "2026-12-15";

/**
 * Everything that makes the site readable by something that is not a browser:
 * robots.txt, sitemap.xml, llms.txt, Markdown on request, the MCP server and its
 * discovery card, and a real 404 for pages that do not exist.
 */

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

const router = Router();

/* ------------------------------------------------------------------ helpers */

function plain(res: Response, type: string, body: string, maxAge = 300) {
  res.status(200).set({ "Content-Type": `${type}; charset=utf-8`, "Cache-Control": `public, max-age=${maxAge}` }).send(body);
}

function llmsTxt(snap: SiteSnapshot): string {
  const { settings: s, baseUrl: b } = snap;
  const out = [
    `# ${s.siteName}`,
    "",
    `> ${s.siteName} presents fine jewellery collections, the brands behind them and the exhibitions where they are shown${s.address ? `, from ${/surat/i.test(s.address) ? "Surat, India" : s.address}` : ""}.`,
    "",
    "This file lists the public pages of the site. Every page can also be returned as Markdown by sending `Accept: text/markdown`. A read-only MCP server is available at /mcp.",
    "",
    "## Pages",
    ...STATIC_PAGES.map((p) => `- [${p.name}](${b}${p.path === "/" ? "/" : p.path})`),
    "",
  ];
  const section = (title: string, lines: string[]) => lines.length && out.push(`## ${title}`, ...lines.slice(0, 40), "");

  section("Collections", snap.collections.map((c) => `- [${c.name}](${b}/our-collection/${c.slug}): ${c.brand}. ${clip(c.description, 100)}`));
  section("Brands", snap.brands.map((x) => `- [${x.name}](${b}/our-brand/${x.slug}): ${clip(x.description, 100)}`));
  section("Exhibitions", snap.exhibitions.map((e) => `- [${e.title}](${b}/Exhibition/${e.slug}): ${e.startDate.toISOString().slice(0, 10)} to ${e.endDate.toISOString().slice(0, 10)}, ${[e.venue, e.city].filter(Boolean).join(", ")}`));
  section("Blog", snap.posts.map((p) => `- [${p.title}](${b}/blog/${p.slug})${p.excerpt ? `: ${clip(p.excerpt, 100)}` : ""}`));

  const contact = [
    ...(s.email ? [`- [${s.email}](mailto:${s.email}): Email`] : []),
    ...(s.phone ? [`- [${s.phone}](${telHref(s.phone)}): Phone`] : []),
    `- [Enquiry form](${b}/contact)`,
  ];
  section("Contact", contact);
  section("Optional", [
    `- [Sitemap](${b}/sitemap.xml)`,
    `- [MCP server card](${b}/.well-known/mcp/server-card.json)`,
  ]);

  return `${out.join("\n").trim()}\n`;
}

function sitemapXml(snap: SiteSnapshot): string {
  const b = snap.baseUrl;
  const { changed } = snap;
  const newest = (...dates: (Date | null | undefined)[]) =>
    new Date(Math.max(0, ...dates.map((d) => d?.getTime() ?? 0)));
  const edits = (...keys: string[]) => keys.map((key) => changed.pages[key]);
  const all = (items: { updatedAt: Date }[]) => items.map((x) => x.updatedAt);

  // When each page last changed: the records it lists, the text edited for it in
  // the admin panel, and the site-wide settings (contact details, header, footer).
  const shared = newest(changed.settings, ...edits("header", "footer"));
  const contentOf = {
    brands: newest(...all(snap.brands)),
    collections: newest(...all(snap.collections)),
    exhibitions: newest(...all(snap.exhibitions)),
    posts: newest(...all(snap.posts)),
  };

  const lastChange: Record<string, Date> = {
    "/": newest(shared, ...edits("home"), contentOf.brands, contentOf.collections),
    "/AboutPage": newest(shared, changed.team, ...edits("about")),
    "/our-team": newest(shared, changed.team, ...edits("team")),
    "/our-brand": newest(shared, contentOf.brands, ...edits("brands", "brandDetail")),
    "/our-collection": newest(shared, contentOf.collections, ...edits("collections", "collectionDetail")),
    "/Exhibition": newest(shared, contentOf.exhibitions, ...edits("exhibitions", "exhibitionDetail")),
    "/blog": newest(shared, contentOf.posts, ...edits("blog")),
    "/contact": newest(shared, ...edits("contact", "enquiry")),
    // Written into the site itself: they change when a new version is released.
    "/pricing": new Date(PRICING_UPDATED),
    "/terms": new Date(TERMS_UPDATED),
  };

  const entries: { path: string; modified: Date }[] = [
    ...STATIC_PAGES.map((p) => ({ path: p.path, modified: lastChange[p.path] ?? shared })),
    ...snap.brands.map((x) => ({ path: `/our-brand/${x.slug}`, modified: newest(x.updatedAt, shared) })),
    ...snap.collections.map((x) => ({ path: `/our-collection/${x.slug}`, modified: newest(x.updatedAt, shared) })),
    ...snap.exhibitions.map((x) => ({ path: `/Exhibition/${x.slug}`, modified: newest(x.updatedAt, shared) })),
    ...snap.posts.map((x) => ({ path: `/blog/${x.slug}`, modified: newest(x.updatedAt, x.publishedAt, shared) })),
  ];

  const day = (date: Date) => (date.getTime() > 0 ? date : new Date()).toISOString().slice(0, 10);

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries
      .map((e) => `  <url><loc>${b}${e.path === "/" ? "/" : e.path}</loc><lastmod>${day(e.modified)}</lastmod></url>`)
      .join("\n") +
    `\n</urlset>\n`
  );
}

/** Whether the client would rather have Markdown than HTML. */
export function prefersMarkdown(accept: string | undefined): boolean {
  if (!accept || !/text\/markdown/i.test(accept)) return false;
  const rank = (type: string) => {
    const parts = accept.split(",").map((s) => s.trim());
    const hit = parts.find((s) => s.toLowerCase().startsWith(type));
    if (!hit) return -1;
    const q = /;\s*q=([\d.]+)/i.exec(hit);
    return q ? Number(q[1]) : 1;
  };
  return rank("text/markdown") >= rank("text/html");
}

const LINK_HEADER = [
  `</sitemap.xml>; rel="sitemap"; type="application/xml"`,
  `</llms.txt>; rel="describedby"; type="text/plain"`,
  `</.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`,
  `</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"`,
  `</mcp>; rel="mcp"`,
].join(", ");

const isPagePath = (p: string) =>
  !/^\/(api|admin|assets|images|fonts|icons|src|@vite|node_modules|\.well-known|mcp)(\/|$)/i.test(p) && !/\.[a-z0-9]{1,6}$/i.test(p);

/* ------------------------------------------------------------------- routes */

router.get("/robots.txt", (_req, res) => {
  plain(
    res,
    "text/plain",
    [
      "User-agent: *",
      "Content-Signal: search=yes, ai-input=yes, ai-train=no",
      "Allow: /",
      "Disallow: /admin",
      "Disallow: /api/",
      "",
      `Sitemap: ${siteBaseUrl()}/sitemap.xml`,
      "",
    ].join("\n"),
    3600,
  );
});

router.get("/sitemap.xml", async (_req, res, next) => {
  try { plain(res, "application/xml", sitemapXml(await getSiteSnapshot())); } catch (e) { next(e); }
});

router.get("/llms.txt", async (_req, res, next) => {
  try { plain(res, "text/plain", llmsTxt(await getSiteSnapshot())); } catch (e) { next(e); }
});

router.get("/.well-known/mcp/server-card.json", (_req, res) => {
  res.set("Cache-Control", "public, max-age=3600").json(serverCard(siteBaseUrl()));
});

router.get("/.well-known/api-catalog", (_req, res) => {
  const b = siteBaseUrl();
  res
    .set({ "Content-Type": "application/linkset+json", "Cache-Control": "public, max-age=3600" })
    .send(JSON.stringify({
      linkset: [{
        anchor: `${b}/mcp`,
        "service-desc": [{ href: `${b}/.well-known/mcp/server-card.json`, type: "application/json" }],
        "service-doc": [{ href: `${b}/llms.txt`, type: "text/plain" }],
      }],
    }));
});

const mcpLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false });

router.get("/mcp", (_req, res) => {
  res.status(405).set("Allow", "POST").json({ error: "Use POST with a JSON-RPC message." });
});

router.post("/mcp", mcpLimiter, json({ limit: "32kb" }), async (req: Request, res: Response) => {
  const body = req.body;
  const batch = Array.isArray(body);
  const results = (await Promise.all((batch ? body : [body]).map(handleRpc))).filter((r) => r !== null);

  if (results.length === 0) return void res.status(202).end();
  res.json(batch ? results : results[0]);
});

/** Markdown for any page, when the client asks for it; also the homepage Link header. */
router.use(async (req: Request, res: Response, next: NextFunction) => {
  if ((req.method !== "GET" && req.method !== "HEAD") || !isPagePath(req.path)) return next();

  res.vary("Accept");
  if (req.path === "/") res.set("Link", LINK_HEADER);
  if (!prefersMarkdown(req.get("accept"))) return next();

  try {
    const snap = await getSiteSnapshot();
    const found = resolvePage(req.path, snap) ?? notFoundPage(snap);
    const markdown = pageToMarkdown(found, snap);
    res
      .status(found.status)
      .set({ "Content-Type": "text/markdown; charset=utf-8", "x-markdown-tokens": String(Math.ceil(markdown.length / 4)) })
      .send(req.method === "HEAD" ? undefined : markdown);
  } catch (error) {
    next(error);
  }
});

/* --------------------------------------------- the page handler (production) */

let templateCache: { mtime: number; html: string } | null = null;

function readTemplate(): string {
  const file = path.join(projectRoot, "dist", "index.html");
  const mtime = fs.statSync(file).mtimeMs;
  if (!templateCache || templateCache.mtime !== mtime) {
    templateCache = { mtime, html: fs.readFileSync(file, "utf8") };
  }
  return templateCache.html;
}

/**
 * Which built file holds the code of the page a path opens. Pages are loaded on
 * demand, so without this hint the browser only learns the file's name after the
 * app has booted and the router asks for it - one more round trip on a slow
 * connection. Naming it in the document lets it download alongside the rest.
 */
const PAGE_CHUNKS: Record<string, [list: string, detail: string]> = {
  aboutpage: ["AboutPage", "AboutPage"],
  "our-team": ["OurTeamPage", "OurTeamPage"],
  "our-brand": ["OurBrandsPage", "BrandDetailPage"],
  "our-collection": ["OurCollectionPage", "CollectionDetailsPage"],
  contact: ["ContactPage", "ContactPage"],
  exhibition: ["ExhibitionPage", "ExhibitionDetailPage"],
  blog: ["BlogListPage", "BlogPostPage"],
  pricing: ["PricingPage", "PricingPage"],
  terms: ["TermsPage", "TermsPage"],
};

let chunkCache: { mtime: number; files: string[] } | null = null;

function pageChunkHint(urlPath: string): string {
  try {
    const parts = urlPath.toLowerCase().split("/").filter(Boolean);
    const entry = parts.length ? PAGE_CHUNKS[parts[0]] : undefined;
    if (!entry) return "";
    const dir = path.join(projectRoot, "dist", "assets");
    const mtime = fs.statSync(dir).mtimeMs;
    if (!chunkCache || chunkCache.mtime !== mtime) chunkCache = { mtime, files: fs.readdirSync(dir) };
    // Every one of these pages opens with the shared hero circle, which the
    // browser would otherwise find only after the page's own file has run.
    const names = [parts.length > 1 ? entry[1] : entry[0], "PageHeroCircle"];
    return names
      .map((name) => chunkCache!.files.find((f) => new RegExp(`^${name}-[A-Za-z0-9_-]{8}\.js$`).test(f)))
      .filter((file): file is string => Boolean(file))
      .map((file) => `<link rel="modulepreload" crossorigin href="/assets/${file}">`)
      .join("");
  } catch {
    return "";
  }
}

/**
 * The catch-all for everything that is not a file: the app shell with the page's
 * own title, description, canonical, structured data and text filled in, and
 * status 404 when there is no such page.
 */
export async function servePage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isPagePath(req.path)) {
      // A missing file (…/missing.js) is a 404, not the app shell.
      return void res.status(404).type("text/plain").send("Not found");
    }

    const snap = await getSiteSnapshot();
    const found = resolvePage(req.path, snap) ?? notFoundPage(snap);

    res.status(found.status).set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    if (req.path === "/") res.set("Link", LINK_HEADER);
    const hint = found.status === 200 ? pageChunkHint(req.path) : "";
    const html = renderHtml(readTemplate(), found, snap);
    res.send(req.method === "HEAD" ? undefined : hint ? html.replace("</head>", `${hint}</head>`) : html);
  } catch (error) {
    // The database is unreachable and there is nothing cached: the plain app
    // shell still lets a browser load the site.
    try {
      res.status(200).set("Cache-Control", "no-cache").sendFile(path.join(projectRoot, "dist", "index.html"));
    } catch {
      next(error);
    }
  }
}

export default router;
