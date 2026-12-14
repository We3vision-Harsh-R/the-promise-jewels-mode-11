import { useRef } from "react";
import { Link } from "react-router-dom";
import { gsap, SCRUB } from "@/lib/gsap.js";
import useGSAP from "@/hooks/useGSAP.js";
import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { typeStyle } from "@/features/page-content/typeStyle.js";
import useRingPhotos from "@/features/rings/useRings.js";
import BrandStrip from "@/components/common/BrandStrip.jsx";


/**
 * Outer circle: 18 cards, 20deg apart, 4.5rem x 18rem items
 * Inner circle: 12 cards, 30deg apart, 3.5rem x 12rem items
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


const INNER_ITEMS = [
  { deg: 0, z: 8 },
  { deg: 30, z: 7 },
  { deg: 60, z: 6 },
  { deg: 90, z: 5 },
  { deg: 120, z: 4 },
  { deg: 150, z: 3 },
  { deg: 180, z: 2 },
  { deg: 210, z: 1 },
  { deg: 240, z: undefined },
  { deg: 270, z: undefined },
  { deg: 300, z: undefined },
  { deg: 330, z: undefined },
];


// Fallback photography, bundled with the site.
//
// Position in these arrays IS the frame number the admin panel shows: entry 0
// is frame 1, entry 1 is frame 2, and so on clockwise around the ring. Admin
// > Home page images replaces them one frame at a time; a frame nobody has
// filled, a failed request or an empty database all keep the photo below, so
// the hero looks exactly as it did before the admin feature existed.


// Copy bundled with the site. Admin > Editor > Home page overrides these at
// runtime; anything not overridden — or a failed request — keeps exactly what
// is written here, so the hero never renders blank.
const HERO_TEXT = {
  titleTop: "Promise",
  titleBottom: "JEWELS",
  "ticker.1": "Claricuts",
  "ticker.2": "Luxifine",
  "ticker.3": "Netram",

  // Shades, declared beside the words they tint in the Editor. These have to
  // be listed here too: useSectionContent treats the fallback as the list of
  // keys it will read, so a colour missing from this object never arrives.
  titleTopColor: "#0E4238",
  titleBottomColor: "#0E4238",
  "ticker.1Color": "#01383B",
  "ticker.1ColorTo": "#3E9C86",
  "ticker.2Color": "#01383B",
  "ticker.2ColorTo": "#3E9C86",
  "ticker.3Color": "#01383B",
  "ticker.3ColorTo": "#3E9C86",
};


// How long one full 360deg loop takes, in seconds. Lower = faster spin.
const OUTER_LOOP_SECONDS = 40;
const INNER_LOOP_SECONDS = 32;


export default function HeroCircle() {
  // Admin-published images for each ring, frame by frame, falling back to the
  // bundled arrays above. Both rings come from one request (see
  // useSectionImages), and both are always the length of their fallback — so
  // OUTER_ITEMS[i] always has an image at outerImages[i].
  const text = useSectionContent("home", "hero", HERO_TEXT);

  // Both rings are Editor content now (Admin > Editor > Home page > Hero).
  // They used to come from a separate "Images" screen with its own table,
  // which meant the photographs lived somewhere other than the words beside
  // them. The bundled arrays still fix the frame COUNT — a saved value
  // replaces a frame, it can never add or drop one.
  const outerImages = useRingPhotos("home");
  const innerImages = useRingPhotos("home", "inner");


  // Each name keeps its own pair of shades. The design paints them top to
  // bottom, so a name needs two colours, not one — set both to the same value
  // in the Editor for a flat colour.
  const tickerNames = [1, 2, 3].map((n) => ({
    name: text[`ticker.${n}`],
    from: text[`ticker.${n}Color`],
    to: text[`ticker.${n}ColorTo`],
    // Each scrolling name carries its own typeface, size, weight and
    // spacing, same as the two lines at the centre of the ring.
    type: typeStyle(text, `ticker.${n}`),
  }));

  const sectionRef = useRef(null);
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const innerWrapperRef = useRef(null);
  const outerWrapperRef = useRef(null);
  const tickerRef = useRef(null);
  const stageRef = useRef(null);
  const titleRef = useRef(null);
  const nameRef = useRef(null);
  const subtitleRef = useRef(null);
  const ctaRef = useRef(null);
  const headerRef = useRef(null);


  useGSAP(
    () => {
      // Continuous idle rotation — always running, independent of scroll.
      if (outerRef.current) {
        gsap.to(outerRef.current, {
          rotation: "+=360",
          duration: OUTER_LOOP_SECONDS,
          ease: "none",
          repeat: -1,
        });
      }


      if (innerRef.current) {
        gsap.to(innerRef.current, {
          rotation: "-=360",
          duration: INNER_LOOP_SECONDS,
          ease: "none",
          repeat: -1,
        });
      }


      const mm = gsap.matchMedia();


      // Both rings stand whole-and-centred on arrival and open outwards as the
      // page scrolls. A card's outer edge sits 1.75 (outer) or 1.5 (inner) ring
      // heights from the centre (see the insets below).
      const fit = () => {
        if (window.matchMedia("(max-width: 1024px)").matches) {
          // Phones, tablets: the outer ring stays inside the hero, clear of its top.
          const radius = outerRef.current.firstElementChild.offsetHeight * 1.75;
          return Math.min(1, (stageRef.current.offsetHeight / 2 - 16) / radius);
        }
        // Laptops and up: the inner ring frames the name, clear of the menu bar;
        // the outer one runs off the top and bottom.
        const radius = innerRef.current.firstElementChild.offsetHeight * 1.5;
        return Math.min(1.35, (window.innerHeight / 2 - 76) / radius);
      };

      [
        [outerWrapperRef.current, 2.4],
        [innerWrapperRef.current, 1.9],
      ].forEach(([ring, zoom]) => {
        gsap.fromTo(
          ring,
          { scale: fit },
          {
            scale: () => fit() * zoom,
            ease: "none",
            force3D: true,
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top top",
              end: "bottom top",
              scrub: SCRUB,
              invalidateOnRefresh: true,
            },
          }
        );
      });


      // Arrival: the rings bloom out from the middle, then the name rises in.
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ defaults: { ease: "power3.out" } })
          .from(innerRef.current, { scale: 0.82, autoAlpha: 0, duration: 1.2 }, 0)
          .from(outerRef.current, { scale: 0.86, autoAlpha: 0, duration: 1.4 }, 0.1)
          .from(nameRef.current, { y: 16, autoAlpha: 0, duration: 0.9 }, 0.35);
      });


      // Phones: the name rides up with the page, shrinking, and stays behind in
      // a frosted strip at the top once it gets there.
      mm.add("(max-width: 1024px)", () => {
        const title = titleRef.current;
        const header = headerRef.current;

        // How far the page scrolls before the name reaches the strip.
        const distance = () => {
          const box = title.getBoundingClientRect();
          const stage = stageRef.current.getBoundingClientRect();
          return Math.max(1, box.top + box.height / 2 - stage.top - header.offsetHeight / 2);
        };

        const dock = (docked) => {
          header.classList.toggle("opacity-0", !docked);
          title.style.visibility = docked ? "hidden" : "";
        };

        // `true`, not SCRUB: the name has to arrive exactly where the strip is.
        gsap
          .timeline({
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top top",
              end: () => `+=${distance()}`,
              scrub: true,
              invalidateOnRefresh: true,
              onLeave: () => dock(true),
              onEnterBack: () => dock(false),
              onRefresh: (self) => dock(self.progress === 1),
            },
          })
          .fromTo(
            title,
            { scale: 1 },
            {
              scale: () =>
                parseFloat(getComputedStyle(header.firstElementChild).fontSize) /
                parseFloat(getComputedStyle(title).fontSize),
              ease: "none",
              duration: 1,
            },
            0
          )
          .fromTo(subtitleRef.current, { autoAlpha: 1 }, { autoAlpha: 0, ease: "none", duration: 0.45 }, 0)
          .fromTo(ctaRef.current, { autoAlpha: 1 }, { autoAlpha: 0, ease: "none", duration: 0.3 }, 0);

        return () => dock(false);
      });


      // Infinite brand ticker
      if (tickerRef.current) {
        gsap.to(tickerRef.current, {
          xPercent: -50,
          duration: 18,
          ease: "none",
          repeat: -1,
        });
      }
    },
    sectionRef,
    []
  );


  return (
    <>
      {/* container-fluid keeps this full-bleed section consistent with the
          rest of the Bootstrap-based page shell. Everything inside is
          Tailwind — the circular layout is absolute/transform positioned,
          not column-based, so Bootstrap's grid doesn't apply here. */}
      <section ref={sectionRef} className="container-fluid p-0 relative overflow-clip bg-white">
        <div
          ref={stageRef}
          className="
            h-[120vh] max-[1025px]:h-[min(170vw,calc(100svh-140px))] sticky top-0 overflow-hidden
            [--outer-ring-h:clamp(14rem,34vmin,28rem)]
            [--outer-card-w:clamp(4.5rem,11vmin,8.5rem)]
            [--outer-card-h:clamp(5.2rem,12.5vmin,9.8rem)]
            [--outer-item-w:var(--outer-card-w)]
            [--inner-ring-h:calc(var(--outer-ring-h)*0.667)]
            [--inner-card-w:calc(var(--outer-card-w)*0.878)]
            [--inner-card-h:calc(var(--outer-card-h)*0.85)]
            [--inner-item-w:var(--inner-card-w)]
            max-[1440px]:[--outer-ring-h:24rem]
            max-[1440px]:[--outer-card-w:7.2rem]
            max-[1440px]:[--outer-card-h:8.4rem]
            max-[1440px]:[--inner-ring-h:16rem]
            max-[1440px]:[--inner-card-w:6rem]
            max-[1440px]:[--inner-card-h:7rem]
            max-[1025px]:[--outer-ring-h:min(49vw,30svh)]
            max-[1025px]:[--outer-card-w:clamp(3.9rem,13vw,7rem)]
            max-[1025px]:[--outer-card-h:clamp(4.3rem,14.2vw,7.7rem)]
            max-[1025px]:[--inner-ring-h:min(39vw,23.8svh)]
            max-[1025px]:[--inner-card-w:clamp(3.5rem,11.8vw,6.3rem)]
            max-[1025px]:[--inner-card-h:clamp(3.9rem,13vw,7rem)]
          "
        >
          <div className="grid grid-cols-6 grid-rows-6 gap-4 w-full h-screen max-[1025px]:h-[min(170vw,calc(100svh-140px))]">
            {/* Outer circle */}
            <div className="[grid-area:1/1/7/7] place-self-center">
              <div
                ref={outerWrapperRef}
                className="relative z-[2]"
              >
                <div ref={outerRef} className="relative flex items-center justify-center">
                  {OUTER_ITEMS.map((item, i) => (
                    <div
                      key={i}
                      className="absolute origin-center [perspective:1000px] rounded-full w-[var(--outer-item-w)] h-[var(--outer-ring-h)]"
                      style={{
                        transform: `rotate(${item.deg}deg)`,
                        zIndex: item.z,
                      }}
                    >
                      <div className="absolute w-[var(--outer-card-w)] h-[var(--outer-card-h)] [inset:-125%_auto_auto] overflow-hidden rounded-[10px] max-[1025px]:ring-1 max-[1025px]:ring-[#C9A15A]/55 max-[1025px]:shadow-[0_10px_20px_-8px_rgba(14,66,56,0.4)]">
                        <img
                          src={outerImages[i % outerImages.length].src}
                          style={outerImages[i % outerImages.length].style}
                          alt=""
                          data-frame={i + 1}
                          decoding="async"
                          className="block w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>


            {/* Inner circle */}
            <div className="[grid-area:1/1/7/7] place-self-center">
              <div ref={innerWrapperRef} className="relative z-[2]">
                <div ref={innerRef} className="relative flex items-center justify-center">
                  {INNER_ITEMS.map((item, i) => (
                    <div
                      key={i}
                      className="absolute origin-center [perspective:1000px] rounded-full w-[var(--inner-item-w)] h-[var(--inner-ring-h)]"
                      style={{
                        transform: `rotate(${item.deg}deg)`,
                        zIndex: item.z,
                      }}
                    >
                      <div className="absolute w-[var(--inner-card-w)] h-[var(--inner-card-h)] [inset:-100%_auto_auto] overflow-hidden rounded-[8px] max-[1025px]:ring-1 max-[1025px]:ring-[#C9A15A]/55 max-[1025px]:shadow-[0_8px_16px_-7px_rgba(14,66,56,0.4)]">
                        <img
                          src={innerImages[i % innerImages.length].src}
                          style={innerImages[i % innerImages.length].style}
                          alt=""
                          data-frame={i + 1}
                          decoding="async"
                          className="block w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>


            {/* Center logo */}
            <div className="[grid-area:1/1/7/7] relative z-[5] flex items-center justify-center">
              <div className="relative z-[6] flex flex-col items-center justify-center gap-4">
                {/* Phones, tablets: a soft champagne light that sets the name apart. */}
                <span
                  aria-hidden="true"
                  className="hidden max-[1025px]:block pointer-events-none absolute -z-10 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[72vw] h-[72vw] max-w-[36rem] max-h-[36rem] rounded-full bg-[radial-gradient(closest-side,rgba(201,161,90,0.18),rgba(201,161,90,0.06)_60%,transparent)]"
                />
                <div ref={nameRef} className="flex flex-col items-center justify-center text-center font-heading">
                  <h1
                    ref={titleRef}
                    style={{ color: text.titleTopColor, ...typeStyle(text, 'titleTop') }}
                    className="
                      m-0 uppercase leading-none whitespace-nowrap font-extralight
                      !text-[clamp(28px,min(4.4vh,2.7vw),54px)] !tracking-[0.08em]
                      max-[1025px]:!text-[min(5vw,38px)] min-[600px]:max-[1025px]:!text-[min(4.1vw,34px)] max-[1025px]:!tracking-[1px] max-[1025px]:!font-normal
                    "
                  >
                    {text.titleTop}
                  </h1>
                  {/* A short gold rule, the menu bar's accent, between the two lines. */}
                  <span
                    ref={subtitleRef}
                    style={{ color: text.titleBottomColor, ...typeStyle(text, 'titleBottom') }}
                    className="
                      flex flex-col items-center gap-3 mt-3 pl-[0.42em] font-semibold whitespace-nowrap
                      !text-[clamp(14px,min(2.2vh,1.3vw),22px)] !tracking-[0.42em]
                      max-[1025px]:!text-[min(3.7vw,24px)] max-[1025px]:!tracking-[0.3em] max-[1025px]:pl-[0.3em] max-[1025px]:mt-2 max-[1025px]:gap-2
                      before:block before:h-px before:w-12 before:-ml-[0.42em] before:bg-[#C9A15A] max-[1025px]:before:-ml-[0.3em]
                    "
                  >
                    {text.titleBottom}
                  </span>
                  <Link
                    ref={ctaRef}
                    to="/our-collection"
                    className="hidden max-[1025px]:inline-flex items-center gap-2 mt-4 min-h-11 px-5 rounded-full bg-[#0E4238] !text-[#F6E7C6] text-[13px] font-medium tracking-[0.06em] !no-underline whitespace-nowrap ring-1 ring-[#C9A15A]/70 shadow-[0_10px_22px_-10px_rgba(14,66,56,0.65)] transition-transform duration-150 ease-out active:scale-[0.96]"
                  >
                    View Collections
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>


          {/* The rings melt into the page below instead of being cut
              off along a straight line. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -bottom-px z-[3] h-24 bg-gradient-to-t from-white via-white/70 to-transparent backdrop-blur-[5px] [mask-image:linear-gradient(to_bottom,transparent,black_55%)]"
          />
        </div>
      </section>


      <BrandStrip ref={headerRef} />


      <div className="w-full overflow-clip whitespace-nowrap bg-white pb-2">
        <div ref={tickerRef} className="flex w-max items-center [will-change:transform]">
          {/* Four copies of the same run: the tween slides the strip by
              -50%, so the second half has to be identical to the first for
              the loop to be seamless. */}
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex items-center">
              {tickerNames.map((item, nameIndex) => (
                <div key={nameIndex} className="flex items-center">
                  <span
                    style={{
                      ...item.type,
                      backgroundImage: `linear-gradient(180deg, ${item.from} 0%, ${item.to} 100%)`,
                    }}
                    className="mr-[60px] text-[10rem] min-[768px]:max-[1024px]:mr-[36px] min-[768px]:max-[1024px]:text-[4.5rem] max-[430px]:mr-[20px] max-[430px]:text-[2.6rem] font-normal font-ticker bg-clip-text text-transparent [-webkit-text-fill-color:transparent]"
                  >
                    {item.name}
                  </span>
                  <span className="mr-[60px] text-[10rem] min-[768px]:max-[1024px]:mr-[36px] min-[768px]:max-[1024px]:text-[4.5rem] max-[430px]:mr-[20px] max-[430px]:text-[2.6rem] font-normal font-ticker bg-clip-text text-transparent [-webkit-text-fill-color:transparent] bg-[linear-gradient(180deg,#00373F_0%,#13464e_30%,#5cc8d4_60%,#21C5D8_100%)]">
                    ✦
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
