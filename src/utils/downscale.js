/**
 * Shrinks a photograph to the size it is actually shown at, once, in good quality.
 *
 * A big photo squeezed into a small card by the browser is resampled on the
 * graphics card in one step, and the result is the sparkle on bright details
 * (windows, lights, jewellery) and a soft, smeared look that gets worse as the
 * card gets smaller. Here the photo is halved step by step on a canvas with
 * high-quality smoothing and drawn at the target size, which keeps it natural.
 *
 * Returns an object URL for the smaller copy, or null when the original should
 * be used as it is (already small enough, or the browser will not let the
 * picture be read). Results are remembered per photo and size.
 */

const cache = new Map()

// Sizes are rounded up to the next step so a card that grows a little does not
// redo the work.
const STEP = 120

function drawTo(source, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)
  return canvas
}

export function downscaleImage(src, cssWidth) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const target = Math.max(240, Math.ceil((cssWidth * dpr) / STEP) * STEP)
  const key = `${src}|${target}`
  if (cache.has(key)) return cache.get(key)

  const job = new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onerror = () => resolve(null)
    img.onload = () => {
      try {
        const w = img.naturalWidth
        const h = img.naturalHeight
        // Within a sixth of the size wanted: nothing to gain.
        if (!w || w <= target * 1.15) return resolve(null)

        let source = img
        let cw = w
        let ch = h
        while (cw / 2 > target) {
          cw = Math.round(cw / 2)
          ch = Math.round(ch / 2)
          source = drawTo(source, cw, ch)
        }
        const finalCanvas = drawTo(source, target, Math.round((ch * target) / cw))
        finalCanvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/jpeg', 0.92)
      } catch {
        // A picture the page may not read (no cross-origin permission): keep the original.
        resolve(null)
      }
    }
    img.src = src
  })

  cache.set(key, job)
  return job
}
