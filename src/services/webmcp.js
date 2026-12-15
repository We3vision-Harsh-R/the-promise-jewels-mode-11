/**
 * WebMCP: lets an AI agent running in the visitor's browser use the site's
 * information through `navigator.modelContext`, where the browser provides it.
 *
 * The tools only read what the website already shows (they call the site's own
 * read-only /mcp endpoint) or move to a public page. Nothing here writes.
 */

const SITE_PAGES = [
  '/', '/AboutPage', '/our-team', '/our-brand', '/our-collection', '/Exhibition', '/blog', '/contact', '/pricing', '/terms',
]

let nextId = 1

async function callServerTool(name, args = {}) {
  const response = await fetch('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } }),
  })
  const data = await response.json()
  if (data.error) throw new Error(data.error.message)
  return data.result
}

const serverTool = (name, title, description, inputSchema = { type: 'object', properties: {} }) => ({
  name,
  title,
  description,
  inputSchema,
  annotations: { readOnlyHint: true },
  execute: (args) => callServerTool(name, args ?? {}),
})

let registered = false

/**
 * Registers the tools now, or as soon as the browser offers `navigator.modelContext`.
 * An agent host can attach it a moment after the page's script has started, so a
 * single look at start-up is not enough: it is checked again once the page has
 * loaded and a little after.
 */
export function registerWebMcpTools() {
  if (typeof window === 'undefined') return
  if (tryRegister()) return

  const again = () => tryRegister()
  window.addEventListener('load', again, { once: true })
  window.setTimeout(again, 1500)
  window.setTimeout(again, 4000)
}

function tryRegister() {
  if (registered) return true
  const modelContext = typeof navigator !== 'undefined' ? navigator.modelContext : undefined
  if (!modelContext) return false
  registered = true

  const tools = [
    serverTool('get_business_info', 'Business information', 'Name, address, phone, email, hours and social profiles of Promise Jewels.'),
    serverTool('get_contact_details', 'Contact details', 'Email, phone and the enquiry form of Promise Jewels.'),
    serverTool('list_brands', 'List brands', 'The jewellery brands presented by Promise Jewels.'),
    serverTool('list_collections', 'List collections', 'The jewellery collections, optionally for one brand.', {
      type: 'object',
      properties: { brand: { type: 'string', description: 'Brand name to filter by (optional).' } },
    }),
    serverTool('list_exhibitions', 'List exhibitions', 'Exhibitions where Promise Jewels shows its jewellery.'),
    serverTool('list_blog_posts', 'List blog posts', 'Published blog articles, newest first.'),
    {
      name: 'open_page',
      title: 'Open a page',
      description: 'Shows a public page of the website to the visitor. Pass one of the known paths.',
      inputSchema: {
        type: 'object',
        properties: { path: { type: 'string', enum: SITE_PAGES } },
        required: ['path'],
      },
      annotations: { readOnlyHint: true },
      async execute({ path }) {
        if (!SITE_PAGES.includes(path)) {
          return { isError: true, content: [{ type: 'text', text: `Unknown page. Use one of: ${SITE_PAGES.join(', ')}` }] }
        }
        window.history.pushState({}, '', path)
        window.dispatchEvent(new PopStateEvent('popstate'))
        return { content: [{ type: 'text', text: `Opened ${path}` }] }
      },
    },
  ]

  try {
    if (typeof modelContext.registerTool === 'function') {
      for (const tool of tools) {
        try {
          // May return a promise that rejects when the tool is already there.
          Promise.resolve(modelContext.registerTool(tool)).catch(() => {})
        } catch {
          // Already registered (hot reload) — leave the existing one.
        }
      }
    } else if (typeof modelContext.provideContext === 'function') {
      modelContext.provideContext({ tools })
    }
  } catch {
    // An agent API that misbehaves must never break the website.
  }
  return true
}
