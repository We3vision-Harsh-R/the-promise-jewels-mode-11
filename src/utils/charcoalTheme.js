/**
 * The black theme of Home 2.
 *
 * Home 2 is the Home page itself, so there is no second copy of any section to
 * keep up to date. Only the colours differ: while Home 2 is open, every teal on
 * the screen (stylesheet rules, inline styles, SVG paint) is swapped for the
 * charcoal black of the jewellery photographs, and put back when the visitor
 * leaves. Gold, white, greys and photographs are left as they are.
 */

// Hues counted as the site's teal. A grey has no hue, so a colour that has
// already been swapped is never swapped twice.
const TEAL_FROM = 162
const TEAL_TO = 205

function charcoalOf(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const chroma = max - min
  if (chroma < 5) return null

  let hue
  if (max === r) hue = 60 * (((g - b) / chroma + 6) % 6)
  else if (max === g) hue = 60 * ((b - r) / chroma + 2)
  else hue = 60 * ((r - g) / chroma + 4)
  if (hue < TEAL_FROM || hue > TEAL_TO) return null

  // The same lightness without the colour: the dark teal becomes the near-black
  // behind the jewellery, the lighter teals its softer greys.
  const grey = Math.round((max + min) / 2)
  return [grey, grey, grey]
}

const hex2 = (n) => n.toString(16).padStart(2, '0')

// #rgb / #rrggbb / #rrggbbaa (also written %23rrggbb inside an SVG data URL),
// and rgb() / rgba() in both comma and space form.
const HEX = /(#|%23)([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/gi
const RGB = /(rgba?\(\s*)(\d+)(\s*,\s*|\s+)(\d+)(\s*,\s*|\s+)(\d+)/gi

// The built site writes see-through colours as oklab(L a b / alpha).
const OKLAB = /oklab\(\s*([\d.]+%?)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*(?:\/\s*([\d.]+%?)\s*)?\)/gi

function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
    return Math.round(255 * Math.min(1, Math.max(0, v)))
  })
}

export function toCharcoal(value) {
  return value
    .replace(OKLAB, (whole, L, a, b, alpha) => {
      const lightness = L.endsWith('%') ? parseFloat(L) / 100 : Number(L)
      const next = charcoalOf(...oklabToRgb(lightness, Number(a), Number(b)))
      return next ? `rgb(${next.join(' ')}${alpha ? ` / ${alpha}` : ''})` : whole
    })
    .replace(HEX,(whole, mark, digits) => {
      const full = digits.length < 6 ? [...digits].map((d) => d + d).join('') : digits
      const next = charcoalOf(...[0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)))
      return next ? mark + next.map(hex2).join('') + full.slice(6) : whole
    })
    .replace(RGB, (whole, open, r, sep1, g, sep2, b) => {
      const next = charcoalOf(Number(r), Number(g), Number(b))
      return next ? `${open}${next[0]}${sep1}${next[1]}${sep2}${next[2]}` : whole
    })
}

const PAINT_ATTRIBUTES = ['fill', 'stroke', 'stop-color']

/** Turns the theme on. Returns the function that puts every colour back. */
export function applyCharcoalTheme() {
  const undo = []

  const swapDeclarations = (style) => {
    for (const property of Array.from(style)) {
      const before = style.getPropertyValue(property)
      const after = toCharcoal(before)
      if (after === before) continue
      const priority = style.getPropertyPriority(property)
      style.setProperty(property, after, priority)
      const written = style.getPropertyValue(property)
      undo.push(() => {
        // Only if nothing else has changed it since.
        if (style.getPropertyValue(property) === written) style.setProperty(property, before, priority)
      })
    }
  }

  const swapRules = (rules) => {
    for (const rule of rules) {
      if (rule.style) swapDeclarations(rule.style)
      if (rule.cssRules) swapRules(rule.cssRules)
    }
  }

  const seenSheets = new WeakSet()
  const swapSheets = () => {
    for (const sheet of document.styleSheets) {
      if (seenSheets.has(sheet)) continue
      try {
        swapRules(sheet.cssRules)
        seenSheets.add(sheet)
      } catch {
        // A stylesheet from another site (fonts) cannot be read; it has none of our colours.
      }
    }
  }

  const swapElement = (element) => {
    if (element.style?.length) swapDeclarations(element.style)
    for (const name of PAINT_ATTRIBUTES) {
      const before = element.getAttribute(name)
      if (!before) continue
      const after = toCharcoal(before)
      if (after === before) continue
      element.setAttribute(name, after)
      undo.push(() => {
        if (element.getAttribute(name) === after) element.setAttribute(name, before)
      })
    }
  }

  const swapTree = (root) => {
    swapElement(root)
    root.querySelectorAll('[style],[fill],[stroke],[stop-color]').forEach(swapElement)
  }

  swapSheets()
  swapTree(document.body)

  // Sections arrive after the first screen, bringing their own styles with them.
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'attributes') {
        swapElement(change.target)
        continue
      }
      change.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return
        if (node.tagName === 'LINK') node.addEventListener('load', swapSheets, { once: true })
        else if (node.tagName !== 'STYLE') swapTree(node)
      })
    }
    swapSheets()
  })
  observer.observe(document.head, { childList: true })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['style', ...PAINT_ATTRIBUTES],
  })
  document.documentElement.classList.add('theme-charcoal')

  return () => {
    observer.disconnect()
    document.documentElement.classList.remove('theme-charcoal')
    undo.reverse().forEach((restore) => restore())
  }
}
