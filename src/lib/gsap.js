import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// A phone's address bar sliding in and out resizes the window mid-scroll.
// Re-measuring for that makes scroll-linked sections jump.
ScrollTrigger.config({ ignoreMobileResize: true });

/**
 * Many components ask for a re-measure as they mount (every reveal, every
 * section, the layout, the page transition, the fonts). Each one used to
 * re-measure the whole page on its own — a dozen full layouts in the first
 * second, which is most of the main-thread time the page spends before it can
 * respond. The requests are now merged: one re-measure runs after the calls go
 * quiet, and never later than a second after the first of them.
 * `ScrollTrigger.refresh(true)` still runs at once.
 */
const measureNow = ScrollTrigger.refresh.bind(ScrollTrigger);
let measureTimer = 0;
let firstRequest = 0;

ScrollTrigger.refresh = (safe) => {
  if (safe) return measureNow(safe);
  if (typeof window === "undefined") return undefined;

  const now = Date.now();
  if (!measureTimer) firstRequest = now;
  window.clearTimeout(measureTimer);

  const wait = Math.max(0, Math.min(250, 1000 - (now - firstRequest)));
  measureTimer = window.setTimeout(() => {
    measureTimer = 0;
    measureNow();
  }, wait);
  return undefined;
};

/**
 * How much extra smoothing a scroll-linked (scrubbed) animation adds.
 *
 * Where Lenis is running (a mouse or trackpad, motion allowed) the scroll
 * position is already eased, so scrubbing smooths it a SECOND time: the
 * animation trails the scroll by two lags stacked, which reads as floaty and
 * different from the sections that do not scrub. There the animation follows the
 * eased position directly (`true`). On touch, where scrolling is native and has
 * no easing of its own, a short scrub gives the same softness.
 */
export const SCRUB =
  typeof window !== "undefined" &&
  !window.matchMedia("(pointer: coarse)").matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? true
    : 0.6;

export { gsap, ScrollTrigger };
