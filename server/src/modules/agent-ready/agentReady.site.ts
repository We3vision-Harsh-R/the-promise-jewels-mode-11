import { prisma } from "../../database/prisma.js";
import { env } from "../../config/env.js";
import { onPublicCacheCleared } from "../../middleware/publicCache.middleware.js";

/**
 * What the site currently says about itself, read once and held for a minute.
 *
 * Everything an agent can ask for — llms.txt, the sitemap, the Markdown pages,
 * the server-rendered HTML, the MCP tools — is built from this one snapshot,
 * so they cannot disagree with each other. Saving anything in the admin panel
 * empties it (onPublicCacheCleared), so a change is visible here as soon as it
 * is on the website.
 */

export interface SiteSettings {
  siteName: string;
  logoUrl: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  businessHours: string | null;
  sameAs: string[];
}

export interface SiteSnapshot {
  baseUrl: string;
  settings: SiteSettings;
  brands: { name: string; slug: string; description: string; updatedAt: Date }[];
  collections: { name: string; slug: string; description: string; brand: string; updatedAt: Date }[];
  exhibitions: {
    title: string;
    slug: string;
    description: string;
    venue: string;
    city: string | null;
    startDate: Date;
    endDate: Date;
    updatedAt: Date;
  }[];
  posts: { title: string; slug: string; excerpt: string | null; publishedAt: Date | null; updatedAt: Date }[];
  /** When the things behind each page last changed, for the sitemap's <lastmod>. */
  changed: { settings: Date; team: Date | null; pages: Record<string, Date> };
}

const TTL_MS = 60_000;

let cached: { at: number; value: SiteSnapshot } | null = null;
let inflight: Promise<SiteSnapshot> | null = null;

onPublicCacheCleared(() => {
  cached = null;
});

export function siteBaseUrl(): string {
  return env.SITE_URL.replace(/\/+$/, "");
}

/** Plain text, one line, no more than `max` characters. */
export function clip(text: string | null | undefined, max = 220): string {
  const flat = (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

async function load(): Promise<SiteSnapshot> {
  const now = new Date();

  const [settings, brands, collections, exhibitions, posts, team, pageEdits] = await Promise.all([
    prisma.settings.findFirst(),
    prisma.brands.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: { name: true, slug: true, description: true, updatedAt: true },
    }),
    prisma.collections.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: { name: true, slug: true, description: true, updatedAt: true, brands: { select: { name: true } } },
    }),
    prisma.exhibitions.findMany({
      where: { isActive: true },
      orderBy: { startDate: "desc" },
      select: {
        title: true,
        slug: true,
        description: true,
        venue: true,
        city: true,
        startDate: true,
        endDate: true,
        updatedAt: true,
      },
    }),
    prisma.blog_posts.findMany({
      where: { status: "published", publishedAt: { lte: now } },
      orderBy: { publishedAt: "desc" },
      select: { title: true, slug: true, excerpt: true, publishedAt: true, updatedAt: true },
    }),
    prisma.team_members.aggregate({ where: { isActive: true }, _max: { updatedAt: true } }),
    prisma.page_content.groupBy({ by: ["page"], _max: { updatedAt: true } }),
  ]);

  const sameAs = [
    settings?.facebookUrl,
    settings?.instagramUrl,
    settings?.linkedinUrl,
    settings?.youtubeUrl,
  ].filter((url): url is string => !!url && /^https?:\/\//i.test(url));

  return {
    baseUrl: siteBaseUrl(),
    settings: {
      siteName: settings?.siteName || env.SITE_NAME,
      logoUrl: settings?.logoUrl ?? null,
      email: settings?.email ?? null,
      phone: settings?.phone ?? null,
      address: settings?.address ?? null,
      businessHours: settings?.businessHours ?? null,
      sameAs,
    },
    brands,
    collections: collections.map(({ brands: brand, ...rest }) => ({ ...rest, brand: brand.name })),
    exhibitions,
    posts,
    changed: {
      settings: settings?.updatedAt ?? new Date(0),
      team: team._max.updatedAt,
      pages: Object.fromEntries(
        pageEdits.flatMap((row) => (row._max.updatedAt ? [[row.page, row._max.updatedAt] as const] : [])),
      ),
    },
  };
}

export async function getSiteSnapshot(): Promise<SiteSnapshot> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;

  // One load at a time: a burst of crawler requests must not become a burst of
  // database queries.
  inflight ??= load()
    .then((value) => {
      cached = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      inflight = null;
    });

  try {
    return await inflight;
  } catch (error) {
    // The database is slow or down: an answer a little out of date is better
    // than none for a crawler.
    if (cached) return cached.value;
    throw error;
  }
}
