import { clip, getSiteSnapshot, type SiteSnapshot } from "./agentReady.site.js";
import { pageToMarkdown, resolvePage, STATIC_PAGES, telHref } from "./agentReady.pages.js";

/**
 * A small, read-only MCP server (Streamable HTTP, stateless).
 *
 * Everything here is information the website already shows to anyone. There is
 * deliberately no tool that writes — an agent that wants to send an enquiry is
 * pointed at the contact page, where the form's own validation and rate limit
 * apply.
 */

export const MCP_PROTOCOL_VERSION = "2025-06-18";
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: Record<string, unknown>, snap: SiteSnapshot) => unknown;
}

const none = { type: "object", properties: {}, additionalProperties: false };

export const TOOLS: ToolDef[] = [
  {
    name: "get_business_info",
    title: "Business information",
    description: "Name, address, phone, email, opening hours and social profiles of Promise Jewels.",
    inputSchema: none,
    run: (_a, snap) => ({
      name: snap.settings.siteName,
      website: `${snap.baseUrl}/`,
      address: snap.settings.address,
      email: snap.settings.email,
      phone: snap.settings.phone,
      businessHours: snap.settings.businessHours,
      social: snap.settings.sameAs,
    }),
  },
  {
    name: "get_contact_details",
    title: "Contact details",
    description: "How to reach Promise Jewels: email, phone and the enquiry form.",
    inputSchema: none,
    run: (_a, snap) => ({
      email: snap.settings.email,
      emailLink: snap.settings.email ? `mailto:${snap.settings.email}` : null,
      phone: snap.settings.phone,
      phoneLink: snap.settings.phone ? telHref(snap.settings.phone) : null,
      address: snap.settings.address,
      enquiryForm: `${snap.baseUrl}/contact`,
    }),
  },
  {
    name: "list_brands",
    title: "List brands",
    description: "The jewellery brands presented by Promise Jewels, with links.",
    inputSchema: none,
    run: (_a, snap) =>
      snap.brands.map((b) => ({ name: b.name, url: `${snap.baseUrl}/our-brand/${b.slug}`, description: clip(b.description, 200) })),
  },
  {
    name: "list_collections",
    title: "List collections",
    description: "The jewellery collections, optionally limited to one brand.",
    inputSchema: {
      type: "object",
      properties: { brand: { type: "string", description: "Brand name to filter by (optional)." } },
      additionalProperties: false,
    },
    run: (args, snap) => {
      const brand = typeof args.brand === "string" ? args.brand.trim().toLowerCase() : "";
      return snap.collections
        .filter((c) => !brand || c.brand.toLowerCase() === brand)
        .map((c) => ({ name: c.name, brand: c.brand, url: `${snap.baseUrl}/our-collection/${c.slug}`, description: clip(c.description, 200) }));
    },
  },
  {
    name: "list_exhibitions",
    title: "List exhibitions",
    description: "Exhibitions where Promise Jewels shows its jewellery, with dates and venues.",
    inputSchema: none,
    run: (_a, snap) =>
      snap.exhibitions.map((e) => ({
        title: e.title,
        url: `${snap.baseUrl}/Exhibition/${e.slug}`,
        startDate: e.startDate.toISOString().slice(0, 10),
        endDate: e.endDate.toISOString().slice(0, 10),
        venue: e.venue,
        city: e.city,
      })),
  },
  {
    name: "list_blog_posts",
    title: "List blog posts",
    description: "Published blog articles, newest first.",
    inputSchema: none,
    run: (_a, snap) =>
      snap.posts.map((p) => ({ title: p.title, url: `${snap.baseUrl}/blog/${p.slug}`, published: p.publishedAt?.toISOString().slice(0, 10), summary: clip(p.excerpt, 200) })),
  },
  {
    name: "get_page",
    title: "Read a page as Markdown",
    description: "Returns a public page of the website as Markdown. Pass its path, for example /our-brand or /contact.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string", description: "Page path, starting with /." } },
      required: ["path"],
      additionalProperties: false,
    },
    run: (args, snap) => {
      const path = typeof args.path === "string" ? args.path : "/";
      const found = resolvePage(path.startsWith("/") ? path.split(/[?#]/)[0] : `/${path}`, snap);
      if (!found) throw new ToolError(`No page at ${path}. Known pages: ${STATIC_PAGES.map((p) => p.path).join(", ")}`);
      return pageToMarkdown(found, snap);
    },
  },
];

class ToolError extends Error {}

type RpcId = string | number | null;
interface RpcRequest { jsonrpc?: string; id?: RpcId; method?: string; params?: Record<string, unknown> }

const reply = (id: RpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: RpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

/** Handles one JSON-RPC message. Returns null for a notification (no response). */
export async function handleRpc(message: RpcRequest): Promise<unknown | null> {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return fail(message?.id ?? null, -32600, "Invalid request");
  }
  if (message.id === undefined) return null; // notification

  const id = message.id;
  const params = message.params ?? {};

  switch (message.method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      return reply(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "promise-jewels", title: "Promise Jewels", version: "1.0.0" },
        instructions:
          "Read-only information about Promise Jewels: collections, brands, exhibitions, blog and contact details. To send an enquiry, direct the person to the contact page.",
      });
    }
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, {
        tools: TOOLS.map(({ name, title, description, inputSchema }) => ({
          name, title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false },
        })),
      });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`);
      try {
        const snap = await getSiteSnapshot();
        const out = tool.run((params.arguments as Record<string, unknown>) ?? {}, snap);
        const text = typeof out === "string" ? out : JSON.stringify(out, null, 2);
        return reply(id, { content: [{ type: "text", text }] });
      } catch (error) {
        if (error instanceof ToolError) {
          return reply(id, { isError: true, content: [{ type: "text", text: error.message }] });
        }
        return fail(id, -32603, "Internal error");
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${message.method}`);
  }
}

export function serverCard(baseUrl: string) {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0",
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: { name: "promise-jewels", title: "Promise Jewels", version: "1.0.0" },
    description:
      "Read-only access to Promise Jewels collections, brands, exhibitions, blog posts and contact details.",
    documentationUrl: `${baseUrl}/llms.txt`,
    transport: { type: "streamable-http", endpoint: "/mcp", url: `${baseUrl}/mcp` },
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false },
    tools: TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema })),
  };
}
