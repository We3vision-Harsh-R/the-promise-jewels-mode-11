import seoRepository from "../seo.repository.js";
import { generateRobots } from "../generators/robots.generator.js";
import { generateSitemap } from "../generators/sitemap.generator.js";
import { generateLlms } from "../generators/llms.generator.js";
import seoSettingsService from "../../seo-settings/seo-settings.service.js";
import { buildMetadata } from "../builders/metadata.builder.js";
import { buildSchema } from "../builders/schema.builder.js";
import { ApiError } from "../../../utils/ApiError.js";
import { SEO_MESSAGES } from "../seo.constants.js";
import { env } from "../../../config/env.js";

/**
 * Pages of the website that always exist, and the name each one goes by in a
 * title. An admin writes their SEO text in the SEO page of the panel, but until
 * they have, the page still deserves a title and description - answering 404
 * for them made every first visit log a failed request, on a site where the
 * pages are plainly there. Anything NOT in this list (a brand, a collection or
 * an exhibition nobody wrote SEO for) still answers 404, so a made-up slug
 * does not get a page.
 */
const STATIC_PAGE_LABELS: Record<string, string> = {
  home: "",
  "our-brand": "Our Brands",
  "our-team": "Our Team",
  contact: "Contact Us",
  "our-collection": "Our Collections",
};

function staticPageLabel(slug: string): string | undefined {
  if (slug in STATIC_PAGE_LABELS) return STATIC_PAGE_LABELS[slug];
  // our-collection-pendants, our-collection-rings, ...
  if (/^our-collection-[a-z0-9-]+$/.test(slug)) {
    return slug
      .slice("our-collection-".length)
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  return undefined;
}

class SeoPublicService {
  async generateRobots() {
    const settings = await seoSettingsService.get();

    return generateRobots(settings.siteUrl);
  }

  async generateSitemap() {
    const settings = await seoSettingsService.get();

    const pages = await seoRepository.findPublishedPages();

    return generateSitemap(settings.siteUrl, pages);
  }

  async generateLlms() {
    const settings = await seoSettingsService.get();

    return generateLlms(settings.siteName, settings.siteUrl);
  }

  /** Site-wide defaults for a page whose own SEO text has not been written. */
  private async defaultMetadata(slug: string, label: string) {
    const settings = await seoSettingsService.get();

    const ogImage =
      settings.defaultOgImage ?? `${settings.siteUrl}${env.DEFAULT_OG_IMAGE}`;

    const metadata = buildMetadata({
      siteUrl: settings.siteUrl,
      siteName: settings.siteName,
      slug: slug === "home" ? "" : slug,
      title: label ? `${label} | ${settings.siteName}` : settings.defaultMetaTitle,
      description: settings.defaultMetaDescription,
      canonicalUrl: null,
      robots: settings.robots,
      ogImage,
      twitterImage: ogImage,
    });

    return { ...metadata, schema: null };
  }

  async getMetadata(slug: string) {
    const page = await seoRepository.findBySlug(slug);

    if (!page) {
      const label = staticPageLabel(slug);

      if (label === undefined) {
        throw new ApiError(404, SEO_MESSAGES.SEO_NOT_FOUND);
      }

      return this.defaultMetadata(slug, label);
    }

    const settings = await seoSettingsService.get();
    
    const fallbackImage =
      settings.defaultOgImage ?? `${settings.siteUrl}${env.DEFAULT_OG_IMAGE}`;

    const ogImage = page.ogImage ?? fallbackImage;

    const twitterImage = page.twitterImage ?? ogImage;
    
    const metadata = buildMetadata({
      siteUrl: settings.siteUrl,
      siteName: settings.siteName,

      slug: page.slug,

      title: page.metaTitle,
      description: page.metaDescription,

      canonicalUrl: page.canonicalUrl,

      robots: page.robots,

      ogImage,
      twitterImage,
    });

    const schema = page.schemaType
      ? buildSchema({
          schemaType: page.schemaType,

          siteName: settings.siteName,

          siteUrl: settings.siteUrl,

          canonicalUrl: page.canonicalUrl ?? undefined,

          logo: fallbackImage,

          title: page.metaTitle,

          description: page.metaDescription,
        })
      : null;

    return {
      ...metadata,

      schema,
    };
  }
}

export default new SeoPublicService();
