import { clip, type SiteSnapshot } from "./agentReady.site.js";

/**
 * One description of each public page, rendered three ways: as the HTML a
 * crawler reads before any JavaScript runs, as Markdown for an agent that asks
 * for it, and as the JSON-LD that says what the page is.
 *
 * The React app still draws what a visitor sees. This only has to say the same
 * things plainly — it is replaced the moment the app mounts.
 */

export type Block =
  | { h2: string }
  | { p: string }
  | { links: { text: string; href: string; note?: string }[] };

export interface AgentPage {
  status: 200 | 404;
  path: string;
  title: string;
  description: string;
  h1: string;
  blocks: Block[];
  schema: Record<string, unknown>[];
  ogType: "website" | "article";
  noindex?: boolean;
}

/** Lists are capped so a page stays small enough to read in one go. */
const LIST_CAP = 30;

export const STATIC_PAGES = [
  { path: "/", name: "Home" },
  { path: "/AboutPage", name: "About" },
  { path: "/our-team", name: "Our team" },
  { path: "/our-brand", name: "Our brands" },
  { path: "/our-collection", name: "Our collections" },
  { path: "/Exhibition", name: "Exhibitions" },
  { path: "/blog", name: "Blog" },
  { path: "/contact", name: "Contact" },
  { path: "/pricing", name: "Pricing" },
  { path: "/terms", name: "Terms of use" },
] as const;

const absolute = (snap: SiteSnapshot, path: string) =>
  path === "/" ? `${snap.baseUrl}/` : `${snap.baseUrl}${path}`;

const dateOnly = (date: Date | null | undefined) =>
  date ? date.toISOString().slice(0, 10) : "";

export function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return `tel:${digits.startsWith("+") ? digits : `+${digits}`}`;
}

/** "Mon-Sat 10:00-19:00" → "Mo-Sa 10:00-19:00", or null when it is not that shape. */
function openingHours(text: string | null): string | null {
  if (!text) return null;
  const times = text.match(/(\d{1,2}:\d{2})\D+(\d{1,2}:\d{2})/);
  if (!times || !/mon\w*\s*[-–to]+\s*sat/i.test(text)) return null;
  const pad = (t: string) => t.padStart(5, "0");
  return `Mo-Sa ${pad(times[1])}-${pad(times[2])}`;
}

function organisation(snap: SiteSnapshot): Record<string, unknown> {
  const { settings } = snap;
  const hours = openingHours(settings.businessHours);

  return {
    "@type": ["JewelryStore", "Organization"],
    "@id": `${snap.baseUrl}/#organization`,
    name: settings.siteName,
    url: absolute(snap, "/"),
    logo: settings.logoUrl || `${snap.baseUrl}/images/PROMISE_LOGO_skin_icon_only.webp`,
    image: settings.logoUrl || `${snap.baseUrl}/images/PROMISE_LOGO_skin_icon_only.webp`,
    description: "Fine jewellery collections, brands and exhibitions.",
    ...(settings.email && { email: settings.email }),
    ...(settings.phone && { telephone: settings.phone }),
    ...(settings.address && {
      address: {
        "@type": "PostalAddress",
        streetAddress: settings.address,
        addressLocality: /surat/i.test(settings.address) ? "Surat" : undefined,
        addressRegion: /surat/i.test(settings.address) ? "Gujarat" : undefined,
        postalCode: settings.address.match(/\b\d{6}\b/)?.[0],
        addressCountry: "IN",
      },
    }),
    ...(hours && { openingHours: hours }),
    ...(settings.sameAs.length > 0 && { sameAs: settings.sameAs }),
    ...((settings.email || settings.phone) && {
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        ...(settings.email && { email: settings.email }),
        ...(settings.phone && { telephone: settings.phone }),
        availableLanguage: ["English", "Gujarati", "Hindi"],
      },
    }),
  };
}

function breadcrumbs(snap: SiteSnapshot, trail: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absolute(snap, item.path),
    })),
  };
}

function itemList(snap: SiteSnapshot, items: { name: string; path: string }[]) {
  return {
    "@type": "ItemList",
    numberOfItems: items.length,
    itemListElement: items.slice(0, LIST_CAP).map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absolute(snap, item.path),
    })),
  };
}

/** The contact block every page ends with: real mailto: and tel: links. */
function contactBlocks(snap: SiteSnapshot): Block[] {
  const { settings } = snap;
  const links: { text: string; href: string; note?: string }[] = [];

  if (settings.email) links.push({ text: settings.email, href: `mailto:${settings.email}`, note: "Email" });
  if (settings.phone) links.push({ text: settings.phone, href: telHref(settings.phone), note: "Phone" });

  const out: Block[] = [{ h2: "Contact" }];
  if (settings.address) out.push({ p: `Address: ${settings.address}` });
  if (settings.businessHours) out.push({ p: `Business hours: ${settings.businessHours}` });
  if (links.length) out.push({ links });
  out.push({
    links: [
      { text: "Contact us", href: absolute(snap, "/contact"), note: "Send an enquiry" },
      { text: "About us", href: absolute(snap, "/AboutPage") },
    ],
  });
  if (settings.sameAs.length) {
    out.push({ links: settings.sameAs.map((href) => ({ text: new URL(href).hostname.replace(/^www\./, ""), href })) });
  }
  return out;
}

const siteNav = (snap: SiteSnapshot): Block => ({
  links: STATIC_PAGES.filter((page) => page.path !== "/").map((page) => ({
    text: page.name,
    href: absolute(snap, page.path),
  })),
});

function withTitle(name: string, snap: SiteSnapshot) {
  const full = `${name} | ${snap.settings.siteName}`;
  return full.length <= 62 ? full : `${name.slice(0, 62 - snap.settings.siteName.length - 4).trimEnd()}… | ${snap.settings.siteName}`;
}

function page(snap: SiteSnapshot, p: Omit<AgentPage, "status" | "schema" | "ogType"> & {
  type?: string | string[];
  extra?: Record<string, unknown>[];
  trail?: { name: string; path: string }[];
  ogType?: "website" | "article";
}): AgentPage {
  const url = absolute(snap, p.path);
  const webPage: Record<string, unknown> = {
    "@type": p.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: p.h1,
    description: p.description,
    isPartOf: { "@id": `${snap.baseUrl}/#website` },
    about: { "@id": `${snap.baseUrl}/#organization` },
    inLanguage: "en",
  };

  const graph: Record<string, unknown>[] = [
    organisation(snap),
    {
      "@type": "WebSite",
      "@id": `${snap.baseUrl}/#website`,
      url: absolute(snap, "/"),
      name: snap.settings.siteName,
      publisher: { "@id": `${snap.baseUrl}/#organization` },
      inLanguage: "en",
    },
    webPage,
    ...(p.trail ? [breadcrumbs(snap, p.trail)] : []),
    ...(p.extra ?? []),
  ];

  return {
    status: 200,
    path: p.path,
    title: p.title,
    description: p.description,
    h1: p.h1,
    blocks: [...p.blocks, ...contactBlocks(snap)],
    schema: graph,
    ogType: p.ogType ?? "website",
  };
}

function linksTo<T>(items: T[], make: (item: T) => { text: string; href: string; note?: string }) {
  return items.slice(0, LIST_CAP).map(make);
}

export function notFoundPage(snap: SiteSnapshot): AgentPage {
  return {
    status: 404,
    path: "/404",
    title: withTitle("Page not found", snap),
    description: "This page does not exist. Use the links to find collections, brands, exhibitions or contact details.",
    h1: "Page not found",
    blocks: [
      { p: "The page you asked for does not exist on this site." },
      siteNav(snap),
      ...contactBlocks(snap),
    ],
    schema: [],
    ogType: "website",
    noindex: true,
  };
}

/**
 * The page for a path, or null when there is no such page. Null is what lets
 * the server answer with a real 404 instead of the app shell for everything.
 */
export function resolvePage(rawPath: string, snap: SiteSnapshot): AgentPage | null {
  const clean = decodeURIComponent(rawPath).replace(/\/+$/, "").toLowerCase() || "/";
  const [, first = "", second, ...rest] = clean.split("/");
  if (rest.length > 0) return null;

  const { settings } = snap;
  const name = settings.siteName;

  if (clean === "/") {
    return page(snap, {
      path: "/",
      title: `${name} | Fine Jewellery Collections & Brands`,
      description: `${name} presents fine jewellery collections, brands and exhibitions from Surat, India. Browse collections or get in touch.`,
      h1: `${name} — fine jewellery from Surat`,
      blocks: [
        { p: `${name} presents jewellery collections, the brands behind them and the exhibitions where they are shown.` },
        { h2: "Explore" },
        siteNav(snap),
        ...(snap.collections.length
          ? [{ h2: "Collections" } as Block, { links: linksTo(snap.collections, (c) => ({ text: c.name, href: absolute(snap, `/our-collection/${c.slug}`), note: clip(c.description, 90) })) } as Block]
          : []),
        ...(snap.brands.length
          ? [{ h2: "Brands" } as Block, { links: linksTo(snap.brands, (b) => ({ text: b.name, href: absolute(snap, `/our-brand/${b.slug}`) })) } as Block]
          : []),
      ],
    });
  }

  if (clean === "/aboutpage") {
    return page(snap, {
      path: "/AboutPage",
      title: withTitle("About Us", snap),
      description: `Learn about ${name}, a jewellery company in Surat, India, and the brands and collections it presents.`,
      h1: `About ${name}`,
      type: "AboutPage",
      trail: [{ name: "About", path: "/AboutPage" }],
      blocks: [
        { p: `${name} is a jewellery company${settings.address ? ` based at ${settings.address}` : ""}.` },
        ...(snap.brands.length ? [{ p: `Brands: ${snap.brands.map((b) => b.name).join(", ")}.` } as Block] : []),
        siteNav(snap),
      ],
    });
  }

  if (clean === "/our-team") {
    return page(snap, {
      path: "/our-team",
      title: withTitle("Our Team", snap),
      description: `Meet the people behind ${name}, the team that designs, sources and presents the jewellery.`,
      h1: "Our team",
      trail: [{ name: "Our team", path: "/our-team" }],
      blocks: [{ p: `The team behind ${name}.` }, siteNav(snap)],
    });
  }

  if (clean === "/our-brand" || (first === "our-brand" && second === undefined)) {
    return page(snap, {
      path: "/our-brand",
      title: withTitle("Our Brands", snap),
      description: `The jewellery brands presented by ${name}: ${snap.brands.slice(0, 5).map((b) => b.name).join(", ") || "browse each brand and its collections"}.`,
      h1: "Our brands",
      type: "CollectionPage",
      trail: [{ name: "Our brands", path: "/our-brand" }],
      extra: [itemList(snap, snap.brands.map((b) => ({ name: b.name, path: `/our-brand/${b.slug}` })))],
      blocks: [
        { links: linksTo(snap.brands, (b) => ({ text: b.name, href: absolute(snap, `/our-brand/${b.slug}`), note: clip(b.description, 110) })) },
      ],
    });
  }

  if (first === "our-brand" && second) {
    const brand = snap.brands.find((b) => b.slug.toLowerCase() === second);
    if (!brand) return null;
    const own = snap.collections.filter((c) => c.brand === brand.name);
    const path = `/our-brand/${brand.slug}`;
    return page(snap, {
      path,
      title: withTitle(brand.name, snap),
      description: clip(brand.description, 155) || `${brand.name}, a jewellery brand presented by ${name}.`,
      h1: brand.name,
      trail: [{ name: "Our brands", path: "/our-brand" }, { name: brand.name, path }],
      extra: [{ "@type": "Brand", name: brand.name, url: absolute(snap, path), description: clip(brand.description, 300) }],
      blocks: [
        { p: clip(brand.description, 600) },
        ...(own.length
          ? [{ h2: `${brand.name} collections` } as Block, { links: linksTo(own, (c) => ({ text: c.name, href: absolute(snap, `/our-collection/${c.slug}`) })) } as Block]
          : []),
      ],
    });
  }

  if (clean === "/our-collection") {
    return page(snap, {
      path: "/our-collection",
      title: withTitle("Our Collections", snap),
      description: `Browse jewellery collections from ${name}: ${snap.collections.slice(0, 5).map((c) => c.name).join(", ") || "rings, necklaces, bangles and more"}.`,
      h1: "Our collections",
      type: "CollectionPage",
      trail: [{ name: "Our collections", path: "/our-collection" }],
      extra: [itemList(snap, snap.collections.map((c) => ({ name: c.name, path: `/our-collection/${c.slug}` })))],
      blocks: [
        { links: linksTo(snap.collections, (c) => ({ text: c.name, href: absolute(snap, `/our-collection/${c.slug}`), note: `${c.brand}. ${clip(c.description, 90)}` })) },
      ],
    });
  }

  if (first === "our-collection" && second) {
    const col = snap.collections.find((c) => c.slug.toLowerCase() === second);
    if (!col) return null;
    const path = `/our-collection/${col.slug}`;
    return page(snap, {
      path,
      title: withTitle(col.name, snap),
      description: clip(col.description, 155) || `${col.name} jewellery collection by ${col.brand}.`,
      h1: col.name,
      type: "CollectionPage",
      trail: [{ name: "Our collections", path: "/our-collection" }, { name: col.name, path }],
      blocks: [
        { p: `Brand: ${col.brand}` },
        { p: clip(col.description, 600) },
      ],
    });
  }

  if (clean === "/exhibition") {
    return page(snap, {
      path: "/Exhibition",
      title: withTitle("Exhibitions", snap),
      description: `Exhibitions and trade shows where ${name} presents its jewellery, with dates and venues.`,
      h1: "Exhibitions",
      type: "CollectionPage",
      trail: [{ name: "Exhibitions", path: "/Exhibition" }],
      extra: [itemList(snap, snap.exhibitions.map((e) => ({ name: e.title, path: `/Exhibition/${e.slug}` })))],
      blocks: [
        { links: linksTo(snap.exhibitions, (e) => ({ text: e.title, href: absolute(snap, `/Exhibition/${e.slug}`), note: `${dateOnly(e.startDate)} to ${dateOnly(e.endDate)}, ${[e.venue, e.city].filter(Boolean).join(", ")}` })) },
      ],
    });
  }

  if (first === "exhibition" && second) {
    const ex = snap.exhibitions.find((e) => e.slug.toLowerCase() === second);
    if (!ex) return null;
    const path = `/Exhibition/${ex.slug}`;
    const place = [ex.venue, ex.city].filter(Boolean).join(", ");
    return page(snap, {
      path,
      title: withTitle(ex.title, snap),
      description: clip(ex.description, 155) || `${ex.title} at ${place}.`,
      h1: ex.title,
      trail: [{ name: "Exhibitions", path: "/Exhibition" }, { name: ex.title, path }],
      extra: [
        {
          "@type": "Event",
          name: ex.title,
          description: clip(ex.description, 300),
          startDate: dateOnly(ex.startDate),
          endDate: dateOnly(ex.endDate),
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: { "@type": "Place", name: ex.venue, address: place },
          organizer: { "@id": `${snap.baseUrl}/#organization` },
          url: absolute(snap, path),
        },
      ],
      blocks: [
        { p: `Dates: ${dateOnly(ex.startDate)} to ${dateOnly(ex.endDate)}` },
        { p: `Venue: ${place}` },
        { p: clip(ex.description, 600) },
      ],
    });
  }

  if (clean === "/blog") {
    return page(snap, {
      path: "/blog",
      title: withTitle("Blog", snap),
      description: `News, stories and guides from ${name}: jewellery, collections and exhibitions.`,
      h1: "Blog",
      type: "CollectionPage",
      trail: [{ name: "Blog", path: "/blog" }],
      extra: [itemList(snap, snap.posts.map((post) => ({ name: post.title, path: `/blog/${post.slug}` })))],
      blocks: [
        snap.posts.length
          ? { links: linksTo(snap.posts, (post) => ({ text: post.title, href: absolute(snap, `/blog/${post.slug}`), note: clip(post.excerpt, 110) })) }
          : { p: "No articles have been published yet." },
      ],
    });
  }

  if (first === "blog" && second) {
    const post = snap.posts.find((x) => x.slug.toLowerCase() === second);
    if (!post) return null;
    const path = `/blog/${post.slug}`;
    return page(snap, {
      path,
      title: withTitle(post.title, snap),
      description: clip(post.excerpt, 155) || `${post.title}, an article from ${name}.`,
      h1: post.title,
      ogType: "article",
      trail: [{ name: "Blog", path: "/blog" }, { name: post.title, path }],
      extra: [
        {
          "@type": "BlogPosting",
          headline: post.title,
          description: clip(post.excerpt, 300),
          datePublished: post.publishedAt?.toISOString(),
          author: { "@id": `${snap.baseUrl}/#organization` },
          publisher: { "@id": `${snap.baseUrl}/#organization` },
          mainEntityOfPage: absolute(snap, path),
        },
      ],
      blocks: [{ p: clip(post.excerpt, 600) }],
    });
  }

  if (clean === "/pricing") {
    return page(snap, {
      path: "/pricing",
      title: withTitle("Pricing", snap),
      description: `How pricing works at ${name}: made-to-order wholesale jewellery, quoted for each enquiry.`,
      h1: "How our pricing works",
      trail: [{ name: "Pricing", path: "/pricing" }],
      blocks: [
        { p: `${name} is a jewellery manufacturer and wholesaler. Designs are made to order and sold in quantity to businesses, so the website shows no price for each piece.` },
        { h2: "What a quote depends on" },
        { p: "The design, the metal and its purity, the stones, the weight, the finish and the quantity." },
        { h2: "How to get a price" },
        { p: "Send an enquiry through the contact page, naming the collection or design and the quantity you need. We reply with a written quote, valid for the period stated in it." },
        { links: [{ text: "Send an enquiry", href: absolute(snap, "/contact") }] },
      ],
    });
  }

  if (clean === "/terms") {
    return page(snap, {
      path: "/terms",
      title: withTitle("Terms of Use", snap),
      description: `The terms for using the ${name} website: enquiries, product information, prices, privacy and content.`,
      h1: "Terms of use",
      trail: [{ name: "Terms of use", path: "/terms" }],
      blocks: [
        { p: `The ${name} website shows collections, brands and exhibitions and takes business enquiries. It is not an online shop: nothing can be bought or paid for on it.` },
        { h2: "Products and prices" },
        { p: "Descriptions and photographs are a guide only and are not an offer to sell. Prices are quoted for each enquiry." },
        { h2: "Your enquiries" },
        { p: "Details sent through the enquiry form (name, email, phone, company, address, message) are used to answer you, and are not sold." },
        { h2: "Content and law" },
        { p: "The text, photographs and logos belong to the company and its brands. The terms are governed by the laws of India; the courts at Surat, Gujarat decide disputes." },
        { links: [{ text: "How pricing works", href: absolute(snap, "/pricing") }] },
      ],
    });
  }

  if (clean === "/contact") {
    return page(snap, {
      path: "/contact",
      title: withTitle("Contact Us", snap),
      description: `Contact ${name} by email, phone or the enquiry form for jewellery enquiries, collections and exhibitions.`,
      h1: `Contact ${name}`,
      type: "ContactPage",
      trail: [{ name: "Contact", path: "/contact" }],
      blocks: [{ p: "Send a business enquiry with the form on this page, or use the details below." }],
    });
  }

  return null;
}

/* ---------------------------------------------------------------- renderers */

const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function pageToMarkdown(p: AgentPage, snap: SiteSnapshot): string {
  const lines = [`# ${p.h1}`, "", `> ${p.description}`, ""];

  for (const block of p.blocks) {
    if ("h2" in block) lines.push(`## ${block.h2}`, "");
    else if ("p" in block) {
      if (block.p) lines.push(block.p, "");
    } else {
      for (const link of block.links) {
        lines.push(`- [${link.text}](${link.href})${link.note ? `: ${link.note}` : ""}`);
      }
      lines.push("");
    }
  }

  lines.push(`Source: ${absolute(snap, p.path === "/404" ? "/" : p.path)}`);
  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function pageToHtmlBody(p: AgentPage): string {
  const out = [`<h1>${esc(p.h1)}</h1>`, `<p>${esc(p.description)}</p>`];

  for (const block of p.blocks) {
    if ("h2" in block) out.push(`<h2>${esc(block.h2)}</h2>`);
    else if ("p" in block) {
      if (block.p) out.push(`<p>${esc(block.p)}</p>`);
    } else {
      out.push(
        "<ul>" +
          block.links
            .map((l) => `<li><a href="${esc(l.href)}">${esc(l.text)}</a>${l.note ? ` — ${esc(l.note)}` : ""}</li>`)
            .join("") +
          "</ul>",
      );
    }
  }

  return `<main>${out.join("")}</main>`;
}

/** Visually hidden, not display:none — present for crawlers, gone when React mounts. */
const HIDDEN =
  "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0";

export function renderHtml(template: string, p: AgentPage, snap: SiteSnapshot): string {
  const url = absolute(snap, p.path === "/404" ? "/" : p.path);
  const image = snap.settings.logoUrl || `${snap.baseUrl}/images/PROMISE_LOGO_skin_icon_only.webp`;
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@graph": p.schema }).replace(/</g, "\\u003c");

  const head = [
    p.noindex ? `<meta name="robots" content="noindex, follow" />` : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="${p.ogType}" />`,
    `<meta property="og:site_name" content="${esc(snap.settings.siteName)}" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<link rel="alternate" type="text/markdown" href="${esc(url)}" />`,
    ...(p.schema.length ? [`<script type="application/ld+json">${jsonLd}</script>`] : []),
  ].join("\n    ");

  return template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(p.title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${esc(p.description)}" />`)
    .replace("</head>", `    ${head}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      `<div id="root"><div style="${HIDDEN}">${pageToHtmlBody(p)}</div></div>`,
    );
}
