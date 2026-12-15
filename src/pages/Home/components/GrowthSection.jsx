import { useEffect, useRef } from "react";
import useRingPhotos from "@/features/rings/useRings.js";
import { gsap, SCRUB } from "@/lib/gsap.js";
import useGSAP from "@/hooks/useGSAP.js";
import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { useNavigate } from "react-router-dom";
import { typeStyle } from "@/features/page-content/typeStyle.js";

/**
 * Outer circle: 18 cards, 20deg apart.
 * These angles + z-index pattern are copied 1:1 from the reference site's CSS.
 */
const OUTER_ITEMS = [
  { deg: 0, z: 8 },
  { deg: 20, z: 7 },
  { deg: 40, z: 6 },
  { deg: 60, z: 5 },
  { deg: 80, z: 4 },
  { deg: 100, z: 3 },
  { deg: 120, z: 2 },
  { deg: 140, z: 1 },
  { deg: 160, z: undefined },
  { deg: 180, z: undefined },
  { deg: 200, z: undefined },
  { deg: 220, z: undefined },
  { deg: 240, z: undefined },
  { deg: 260, z: undefined },
  { deg: 280, z: undefined },
  { deg: 300, z: undefined },
  { deg: 320, z: undefined },
  { deg: 340, z: undefined },
];


// Default copy — the homepage/about/brands pages render this section with no
// props at all and get exactly this. The collection pages reuse the same
// circle for their "Explore Collections" CTA by overriding these.
//
// On the homepage these are also the fallback for Admin > Editor > Home page:
// whatever is saved there wins, and anything unsaved keeps the copy below.
const DEFAULT_EYEBROW = "JEWELLERY MANUFACTURER & WHOLESALER";
const DEFAULT_TITLE = "Let’s Drive";
const DEFAULT_HIGHLIGHT = "Growth";
const DEFAULT_SUBTITLE =
  "From concept to craftsmanship, Promise Jewels Private Limited delivers premium-quality jewellery manufacturing and wholesale solutions tailored to your business needs.";
const DEFAULT_CTA_TEXT = "Get Started";

const GROWTH_TEXT = {
  eyebrow: DEFAULT_EYEBROW,
  title: DEFAULT_TITLE,
  highlight: DEFAULT_HIGHLIGHT,
  subtitle: DEFAULT_SUBTITLE,
  ctaLabel: DEFAULT_CTA_TEXT,

  // This section already DECLARED seven colour fields in the Editor, but
  // nothing here ever read them: an admin could set them, save, and see no
  // change, because the page-wide "Colours" section set the variables these
  // elements actually used. The fields are now the ones below, and they are
  // read. useSectionContent only reads keys the fallback declares, so every
  // shade has to be listed here.
  eyebrowColor: "#0E4238",
  titleColor: "#0E4238",
  highlightColor: "#C9A15A",
  subtitleColor: "#0E4238",
  ctaLabelColor: "#FFFFFF",
  ctaBgColor: "#01383B",
  ctaBgColorTo: "#3E9C86",
};

// How long one full 360deg loop takes at idle, in seconds. Lower = faster spin.
const OUTER_LOOP_SECONDS = 40;

// Scroll-reactive rotation/zoom tuning
const BASE_SPEED = 360 / (OUTER_LOOP_SECONDS * 60); // deg per frame at ~60fps idle
const SCROLL_SPEED_BOOST = 2; // how much faster it spins while actively scrolling
const ZOOM_ON_SCROLL_DOWN = 1.08; // extra zoom bump while scrolling down
const NORMAL_ZOOM = 1.1; // resting zoom (on top of the base 1.4 wrapper scale)
const SMOOTHING = 0.06; // lerp factor — lower = smoother/slower to react
const IDLE_REVERT_MS = 160; // time after scroll stops before reverting to idle clockwise

const CIRCLE_COMPONENT_VARS =
  "[--hero-height:clamp(100px,95vh,1000px)] " +
  "[--outer-ring-h:clamp(18rem,34vmin,28rem)] " +
  "[--outer-card-w:clamp(3.8rem,9vmin,7rem)] " +
  "[--outer-card-h:clamp(4.5rem,10vmin,8rem)] " +
  "[--outer-item-w:var(--outer-card-w)] " +
  "min-[768px]:max-[1024px]:[--hero-height:550px] " +
  "min-[768px]:max-[1024px]:[--outer-ring-h:11.5rem] " +
  "min-[768px]:max-[1024px]:[--outer-card-w:3rem] " +
  "min-[768px]:max-[1024px]:[--outer-card-h:3.5rem] " +
  "max-[430px]:[--hero-height:680px] " +
  "max-[430px]:[--outer-ring-h:6.5rem] " +
  "max-[430px]:[--outer-card-w:2rem] " +
  "max-[430px]:[--outer-card-h:2.3rem]";

// `page` picks whose copy the band shows. Home, Brands and Blog share the Home
// copy (their Editor tabs say so); About keeps its own and passes page="about".
export default function GrowthSection({ page = "home" } = {}) {
  const text = useSectionContent(page, "growth", GROWTH_TEXT);
  // The band's ring turns the shared ring photographs (Admin > Rings).
  const ringPhotos = useRingPhotos("growth");
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const outerRef = useRef(null);
  const outerWrapperRef = useRef(null);

  // Scroll-reactive rotation + zoom bump — always spinning slowly clockwise;
  // speeds up and zooms in slightly while scrolling down, reverses to
  // anticlockwise and shrinks back while scrolling up, then resumes idle
  // clockwise drift once scrolling settles. Deliberately vanilla rAF, not
  // GSAP — this needs frame-by-frame lerp control that's easier to reason
  // about as a raw loop than as a tween.
  useEffect(() => {
    let rafId;
    let rotation = 0;
    let speed = BASE_SPEED;
    let targetSpeed = BASE_SPEED;
    let scale = NORMAL_ZOOM;
    let targetScale = NORMAL_ZOOM;

    let lastScrollY = window.scrollY;
    let revertTimeout = null;

    const handleScroll = () => {
      const currentY = window.scrollY;
      const diff = currentY - lastScrollY;
      lastScrollY = currentY;

      if (diff > 0) {
        // Scrolling down: speed up (still clockwise) + zoom in slightly
        targetSpeed = BASE_SPEED * SCROLL_SPEED_BOOST;
        targetScale = ZOOM_ON_SCROLL_DOWN;
      } else if (diff < 0) {
        // Scrolling up: reverse to anticlockwise + return to normal size
        targetSpeed = -BASE_SPEED * SCROLL_SPEED_BOOST;
        targetScale = NORMAL_ZOOM;
      }

      if (revertTimeout) clearTimeout(revertTimeout);
      revertTimeout = setTimeout(() => {
        // Scrolling has settled — resume slow clockwise idle drift
        targetSpeed = BASE_SPEED;
        targetScale = NORMAL_ZOOM;
      }, IDLE_REVERT_MS);
    };

    const loop = () => {
      speed += (targetSpeed - speed) * SMOOTHING;
      scale += (targetScale - scale) * SMOOTHING;
      rotation += speed;

      if (outerRef.current) {
        outerRef.current.style.transform = `rotate(${rotation}deg) scale(${scale})`;
      }

      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    // The loop runs only while the ring is on screen: off screen it would take
    // frame time from whatever the visitor is actually looking at.
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(rafId);
      if (entry.isIntersecting) rafId = requestAnimationFrame(loop);
    });
    watcher.observe(sectionRef.current);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (revertTimeout) clearTimeout(revertTimeout);
      cancelAnimationFrame(rafId);
      watcher.disconnect();
    };
  }, []);

  // Big cinematic zoom-through as the page scrolls past the hero — layered
  // on top of the reactive spin/zoom above, since it lives on the wrapper
  // element while the reactive loop drives the inner block.
  useGSAP(
    () => {
      if (outerWrapperRef.current && sectionRef.current) {
        gsap.fromTo(
          outerWrapperRef.current,
          { scale: 1.1 },
          {
            scale: 2,
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top top",
              end: "+=3500",
              scrub: SCRUB,
            },
          }
        );
      }
    },
    sectionRef,
    []
  );

  return (
    <section ref={sectionRef} className="relative overflow-clip bg-white">
      <div className={`h-[var(--hero-height)] sticky top-0 overflow-hidden ${CIRCLE_COMPONENT_VARS}`}>
        <div className="relative w-full h-full">
          {/* Outer circle */}
          <div className="absolute left-1/2 top-full z-[2] max-[430px]:top-[455px]">
            <div
              ref={outerWrapperRef}
              className="relative z-[2] scale-[1.4] min-[768px]:max-[1024px]:scale-100 max-[430px]:scale-100"
            >
              <div
                ref={outerRef}
                className="relative flex items-center justify-center will-change-transform [backface-visibility:hidden]"
              >
                {OUTER_ITEMS.map((item, i) => (
                  <div
                    key={i}
                    className="absolute origin-center [perspective:1000px] rounded-full w-[var(--outer-item-w)] h-[var(--outer-ring-h)] [backface-visibility:hidden]"
                    style={{
                      transform: `rotate(${item.deg}deg)`,
                      zIndex: item.z,
                    }}
                  >
                    <div className="absolute w-[var(--outer-card-w)] h-[var(--outer-card-h)] [inset:-125%_auto_auto] overflow-hidden rounded-[10px]">
                      <img
                        src={ringPhotos[i % ringPhotos.length].src}
                        style={ringPhotos[i % ringPhotos.length].style}
                        alt=""
                        loading="lazy"
                        className="block w-full h-full object-cover"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Center content */}
          {/* Phones: the ring is centred on the Get Started button. The copy sits above the ring's
              top edge, and the button is placed on the ring's middle (455px down the band). */}
          {/* Phones only: at 78% of a 300px box the copy block — which is ~270px
              tall once the type is legible — ran off the bottom of the hero and
              was cut off by its overflow-hidden, taking the CTA with it. The
              box is taller now and the copy sits above the ring's arc, which on
              a phone is small enough to crowd the text rather than frame it the
              way the full-size ring does. */}
          <div className="absolute left-1/2 top-[70%] -translate-x-1/2 -translate-y-1/2 z-[5] flex items-center justify-center w-full text-[2.3rem] min-[768px]:max-[1024px]:top-[78%] max-[430px]:top-[34px] max-[430px]:translate-y-0">
            <div className="flex flex-col justify-start items-center relative z-[6] text-center px-[1rem] text-[2.3rem]">
              <p
                style={{ color: text.eyebrowColor, ...typeStyle(text, 'eyebrow') }}
                className="mt-0 mb-[40px] text-[12px] font-semibold tracking-[0.25em] uppercase min-[768px]:max-[1024px]:text-[9px] min-[768px]:max-[1024px]:mb-[20px] max-[430px]:text-[11px] max-[430px]:tracking-[0.18em] max-[430px]:mb-[14px]"
              >
                {text.eyebrow}
              </p>
              <h1
                style={{ color: text.titleColor, ...typeStyle(text, 'title') }}
                className="mt-0 mb-[16px] text-[4.25rem] leading-[1.1] font-medium min-[768px]:max-[1024px]:text-[2.6rem] min-[768px]:max-[1024px]:mb-[12px] max-[430px]:text-[1.85rem] max-[430px]:mb-[10px]"
              >
                {text.title}{" "}
                <span style={{ color: text.highlightColor, ...typeStyle(text, 'highlight') }} className="font-semibold">
                  {text.highlight}
                </span>
              </h1>
              <p
                style={{ color: text.subtitleColor, ...typeStyle(text, 'subtitle') }}
                className="mt-0 mb-[24px] max-w-[34rem] text-[1rem] leading-[1.6] [opacity:0.75] min-[768px]:max-[1024px]:text-[0.8rem] min-[768px]:max-[1024px]:max-w-[26rem] min-[768px]:max-[1024px]:mb-[20px] max-[430px]:text-[0.94rem] max-[430px]:leading-[1.55] max-[430px]:max-w-[19rem] max-[430px]:mb-[16px]"
              >
                {text.subtitle}
              </p>
              <button
                type="button"
                // "Get Started" goes to the Contact page. The button used to do
                // nothing at all, on every page that shows this band.
                onClick={() => navigate("/contact")}
                style={{
                  color: text.ctaLabelColor,
                  ...typeStyle(text, 'ctaLabel'),
                  backgroundImage: `linear-gradient(180deg, ${text.ctaBgColor} 0%, ${text.ctaBgColorTo} 100%)`,
                }}
                className="border-0 rounded-full px-[40px] py-[20px] mt-[20px] max-[430px]:absolute max-[430px]:left-1/2 max-[430px]:top-[421px] max-[430px]:mt-0 max-[430px]:-translate-x-1/2 max-[430px]:-translate-y-1/2 max-[430px]:whitespace-nowrap text-[1rem] font-semibold cursor-pointer min-[768px]:max-[1024px]:px-[24px] min-[768px]:max-[1024px]:py-[10px] min-[768px]:max-[1024px]:text-[0.75rem] max-[430px]:px-[26px] max-[430px]:py-[13px] max-[430px]:text-[0.88rem]"
              >
                {text.ctaLabel}
              </button>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-0 z-[2] h-[150%] bg-white/25" />

        <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[min(95%,250rem)] h-[2px] bg-[#070707] z-[6]" />
      </div>
    </section>
  );
}
