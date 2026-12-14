import { Suspense, useEffect, useLayoutEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "@/components/common/Navbar.jsx";
import SmoothScroll from "@/components/common/SmoothScroll.jsx";
import SiteContextMenu from "@/components/common/SiteContextMenu.jsx";
import SelectionHighlight from "@/components/common/SelectionHighlight.jsx";
import PageTransition from "@/components/common/PageTransition.jsx";
import { scrollToTarget, settleToSection } from "@/utils/scroll.js";
import { prefetchPages } from "@/app/routes/lazyPages.js";
import { pingVisit } from "@/features/visitors/tracker.js";
import { ScrollTrigger } from "@/lib/gsap.js";
import { startContentSync, useContentTick } from "@/services/contentSync.js";

/**
 * Rendered next to the page, inside the same Suspense boundary, so it mounts
 * only once the page's code has arrived. Pages are loaded on demand, and the
 * page's pins are created as it mounts — measuring them again a moment later,
 * when the layout has settled, is what keeps their start and end positions true.
 */
function RemeasureWhenPageMounts() {
  useEffect(() => {
    const first = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    const second = window.setTimeout(() => ScrollTrigger.refresh(), 900);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, []);

  return null;
}

export default function ClientLayout() {
  const { pathname, hash } = useLocation();

  // Pages that are already open pick up a save made in the admin panel: every
  // few seconds (and when the tab comes back into view) the site asks the
  // server whether anything changed, and refetches what it shows if it did.
  const contentTick = useContentTick();
  useEffect(() => {
    startContentSync();
  }, []);

  // New text or pictures change a section's height; re-measure the pinned and
  // scroll-linked sections once the update has landed.
  useEffect(() => {
    if (contentTick === 0) return undefined;
    const timer = window.setTimeout(() => ScrollTrigger.refresh(), 700);
    return () => window.clearTimeout(timer);
  }, [contentTick]);

  // Section links that live on another page — "Our Team" in the navbar and
  // footer points at the leaders section of /AboutPage — navigate with a
  // hash. React Router does not scroll for a hash on its own, and the target
  // does not exist until the new page has rendered.
  useLayoutEffect(() => {
    if (!hash) {
      // Neither the browser (reload, Back) nor ScrollTrigger may put the
      // visitor back halfway down: every page opens on its hero.
      ScrollTrigger.clearScrollMemory("manual");
      // A new page starts at its top at once. An eased scroll here would glide
      // up through the new page from wherever the last one was left.
      scrollToTarget(0, { immediate: true });
      return undefined;
    }

    return settleToSection(hash.slice(1));
  }, [pathname, hash]);

  // Tells the server this visitor is here — on arrival, on every page change,
  // and every thirty seconds while the tab is in view. Only a country and a page
  // are kept; see features/visitors/tracker.js.
  useEffect(() => {
    pingVisit(pathname);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") pingVisit(pathname);
    }, 30000);

    return () => window.clearInterval(timer);
  }, [pathname]);

  // Once the first page has loaded, fetch the others while the browser is idle
  // so every link after this one opens instantly.
  useEffect(() => {
    // Not on load: fetching and compiling every other page's code right after
    // the first screen competes with it for the main thread. It starts when the
    // visitor first does something (move, scroll, touch, key), or after ten
    // quiet seconds, so the next click is still instant.
    const events = ["pointerdown", "pointermove", "scroll", "touchstart", "keydown"];
    const start = () => {
      events.forEach((name) => window.removeEventListener(name, start));
      window.clearTimeout(fallback);
      prefetchPages();
    };
    const fallback = window.setTimeout(start, 10000);
    events.forEach((name) => window.addEventListener(name, start, { once: true, passive: true }));

    return () => {
      window.clearTimeout(fallback);
      events.forEach((name) => window.removeEventListener(name, start));
    };
  }, []);

  return (
    <div className="web-theme">
      {/* Both are render-null and self-disable on touch / reduced-motion, so
          they cost nothing on devices that should not have them. */}
      <SmoothScroll />
      <SiteContextMenu />
      <SelectionHighlight />
      <Navbar />
      {/* Keyed on the path so each route mounts a fresh wrapper and replays
          the entrance, instead of the router swapping content in silently. */}
      <PageTransition key={pathname}>
        <Suspense fallback={null}>
          <Outlet />
          <RemeasureWhenPageMounts />
        </Suspense>
      </PageTransition>
    </div>
  );
}
