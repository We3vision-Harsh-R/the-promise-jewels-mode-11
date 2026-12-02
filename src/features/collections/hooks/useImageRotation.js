import { useEffect, useRef } from 'react'

// How far the picture may turn either way. The limit is applied to every input
// below (mouse position, drag, arrow keys), so nothing can push past it.
export const MAX_ROTATION_DEG = 40

const KEY_STEP_DEG = 10
const PERSPECTIVE_PX = 1400
// Time constant of the easing: the picture closes ~63% of the remaining angle
// every this-many milliseconds, whatever the frame rate.
const EASE_MS = 90

const clamp = (deg) => Math.max(-MAX_ROTATION_DEG, Math.min(MAX_ROTATION_DEG, deg))

/**
 * Lets a visitor turn a picture left and right, up to ±40°, like picking up a
 * piece of jewellery and looking at it from the side.
 *
 *   mouse   move across the card to turn it; leave and it eases back
 *   drag    press and drag sideways, with a mouse or a finger; let go and it
 *           eases back. Vertical swipes still scroll the page.
 *   keys    ← and → on the focused card, Esc/Home to straighten
 *
 * Only `transform` on the picture itself is changed — no re-encoding, no resize,
 * no layout — so the file is shown at its original quality and proportions, and
 * the work stays on the GPU. Nothing here touches React state while moving.
 *
 * `enabled` is false for every collection the admin has not approved, in which
 * case no listener is added and the card behaves exactly as it always has.
 */
export default function useImageRotation(enabled) {
  const hostRef = useRef(null) // receives the pointer and key events
  const turnRef = useRef(null) // the picture that is turned

  useEffect(() => {
    const host = hostRef.current
    const turn = turnRef.current
    if (!enabled || !host || !turn) return undefined

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let current = 0
    let target = 0
    let frame = 0
    let last = 0
    let drag = null

    const paint = () => {
      turn.style.transform = `perspective(${PERSPECTIVE_PX}px) rotateY(${current.toFixed(2)}deg)`
    }

    const settle = () => {
      // Back at rest: hand the picture back to the page's own styles.
      turn.style.transform = ''
      turn.style.transition = ''
      turn.style.willChange = ''
    }

    const step = (now) => {
      const dt = last ? Math.min(now - last, 64) : 16
      last = now

      const remaining = target - current
      if (reduceMotion || Math.abs(remaining) < 0.05) {
        current = target
        frame = 0
        last = 0
        if (current === 0) settle()
        else paint()
        return
      }

      current += remaining * (1 - Math.exp(-dt / EASE_MS))
      paint()
      frame = requestAnimationFrame(step)
    }

    const turnTo = (deg) => {
      target = clamp(deg)
      if (!turn.style.willChange) {
        // The page's own transition on `transform` would make a following
        // finger lag behind it; the easing here replaces it while turning.
        turn.style.transition = 'none'
        turn.style.willChange = 'transform'
      }
      if (!frame) frame = requestAnimationFrame(step)
    }

    // Where the pointer is across the card: left edge = -40°, right edge = +40°,
    // so the picture turns to face it.
    const angleAt = (clientX) => {
      const box = host.getBoundingClientRect()
      return ((clientX - box.left) / box.width - 0.5) * 2 * MAX_ROTATION_DEG
    }

    const onEnter = (event) => {
      if (event.pointerType === 'mouse' && !drag) turnTo(angleAt(event.clientX))
    }

    const onDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      drag = { id: event.pointerId, startX: event.clientX, startAngle: target }
      try {
        // Keeps the drag going when the finger or mouse leaves the card.
        host.setPointerCapture(event.pointerId)
      } catch {
        // No active pointer to capture (synthetic event): dragging still works without it.
      }
    }

    const onMove = (event) => {
      if (drag && event.pointerId === drag.id) {
        // The whole width of the card is the whole ±40° range.
        const perPixel = (2 * MAX_ROTATION_DEG) / host.getBoundingClientRect().width
        turnTo(drag.startAngle + (event.clientX - drag.startX) * perPixel)
      } else if (event.pointerType === 'mouse') {
        turnTo(angleAt(event.clientX))
      }
    }

    const onUp = (event) => {
      if (!drag || event.pointerId !== drag.id) return
      drag = null
      // A mouse is still over the card, so keep following it; a finger is gone.
      turnTo(event.pointerType === 'mouse' && event.type === 'pointerup' ? angleAt(event.clientX) : 0)
    }

    const onLeave = () => {
      if (!drag) turnTo(0)
    }

    const onKey = (event) => {
      if (event.key === 'ArrowLeft') turnTo(target - KEY_STEP_DEG)
      else if (event.key === 'ArrowRight') turnTo(target + KEY_STEP_DEG)
      else if (event.key === 'Escape' || event.key === 'Home') turnTo(0)
      else return
      event.preventDefault()
    }

    const onBlur = () => turnTo(0)
    const noNativeDrag = (event) => event.preventDefault()

    host.addEventListener('pointerenter', onEnter)
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    host.addEventListener('pointerleave', onLeave)
    host.addEventListener('keydown', onKey)
    host.addEventListener('blur', onBlur)
    // The browser's own "drag this image" ghost would fight the rotation.
    turn.addEventListener('dragstart', noNativeDrag)

    return () => {
      host.removeEventListener('pointerenter', onEnter)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('pointerleave', onLeave)
      host.removeEventListener('keydown', onKey)
      host.removeEventListener('blur', onBlur)
      turn.removeEventListener('dragstart', noNativeDrag)
      cancelAnimationFrame(frame)
      settle()
    }
  }, [enabled])

  return { hostRef, turnRef }
}
