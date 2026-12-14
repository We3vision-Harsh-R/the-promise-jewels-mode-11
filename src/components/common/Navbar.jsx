import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Crown, Gem, House, Info, Mail } from "lucide-react";
import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { scrollToTop } from "@/utils/scroll.js";
import "./Navbar.css";

// Only the pages a visitor comes for. Our Team, Exhibitions and Blog are still
// linked from the footer.
//
// `key` is the label's field in Admin > Editor > Header. The hrefs are NOT
// editable: they are routes (checked against AppRoutes.jsx), and a typo in one
// would produce a button that leads nowhere.
// `also` lists other pages that light up the same button.
// `jewel` is the raised button in the middle of the bar.
const MENU = [
  { key: "link1", title: "Home", href: "/", icon: House, also: ["/home-2"] },
  { key: "link2", title: "About", href: "/AboutPage", icon: Info, also: ["/our-team"] },
  { key: "link5", title: "Collections", href: "/our-collection", icon: Gem, jewel: true },
  { key: "link4", title: "Our Brand", href: "/our-brand", icon: Crown },
  { key: "link8", title: "Contact Us", href: "/contact", icon: Mail },
];

// Bundled labels and shades — the fallback, and the keys this bar reads.
const BAR = {
  linkColor: "#F7F3EA",
  linkHoverColor: "#C9A15A",
  background: "#01383B",
  ...Object.fromEntries(MENU.map((item) => [item.key, item.title])),
};

const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];

// The router ignores case and a trailing slash, so this does too.
const normalise = (path) => path.toLowerCase().replace(/\/+$/, "") || "/";

function activeIndex(pathname) {
  const path = normalise(pathname);
  return MENU.findIndex(({ href, also = [] }) =>
    [href, ...also].map(normalise).some((base) => path === base || (base !== "/" && path.startsWith(`${base}/`)))
  );
}

/** The site menu: a glass bar floating at the bottom of every page. */
export default function Navbar() {
  // Menu wording and colours from Admin > Editor > Header.
  const bar = useSectionContent("header", "bar", BAR);
  const { pathname } = useLocation();
  const current = activeIndex(pathname);

  const dockRef = useRef(null);
  const listRef = useRef(null);
  const itemRefs = useRef([]);
  const [lens, setLens] = useState(null);
  // Which button is throwing sparks; `id` restarts them on a second press.
  const [burst, setBurst] = useState(null);

  // Where the highlight sits. Measured from the button itself, so it follows a
  // renamed label, the web font arriving and a phone being rotated.
  useLayoutEffect(() => {
    const measure = () => {
      const item = itemRefs.current[current];
      if (!item) return setLens(null);

      const left = item.offsetLeft;
      const right = listRef.current.offsetWidth - left - item.offsetWidth;
      // The direction of travel decides which edge leads, which is what makes
      // the highlight stretch like liquid on its way across.
      setLens((previous) => ({
        left,
        right,
        toward: !previous || previous.left === left ? previous?.toward : left > previous.left ? "right" : "left",
      }));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(listRef.current);
    itemRefs.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, [current]);

  // The gold ring around the jewel fills as the page is read. Written straight
  // to the element, so scrolling never re-renders the menu.
  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      dockRef.current?.style.setProperty("--dock-progress", progress.toFixed(3));
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pathname]);

  // A soft light on the glass that follows the mouse.
  const handlePointerMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--dock-light", `${event.clientX - box.left}px`);
  };

  const handleClick = (event, href, index) => {
    setBurst((previous) => ({ index, id: (previous?.id ?? 0) + 1 }));

    // Pressing the button for the page you are already on takes you to its top.
    if (normalise(pathname) !== normalise(href)) return;
    event.preventDefault();
    scrollToTop();
  };

  return (
    <div
      ref={dockRef}
      className="pj-dock"
      style={{
        "--dock-bg": bar.background,
        "--dock-fg": bar.linkColor,
        "--dock-accent": bar.linkHoverColor,
      }}
    >
      <nav className="pj-dock__glass" aria-label="Main" onPointerMove={handlePointerMove}>
        <ul ref={listRef} className="pj-dock__list">
          {lens && (
            <li
              aria-hidden="true"
              className="pj-dock__lens"
              data-toward={lens.toward}
              data-hidden={MENU[current]?.jewel || undefined}
              style={{ left: lens.left, right: lens.right }}
            />
          )}
          {MENU.map(({ key, title, href, icon: Icon, jewel }, index) => (
            <li
              key={key}
              className={jewel ? "pj-dock__item pj-dock__item--jewel" : "pj-dock__item"}
              style={{ "--dock-order": index }}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
            >
              <Link
                to={href}
                className="pj-dock__link"
                aria-current={index === current ? "page" : undefined}
                onClick={(event) => handleClick(event, href, index)}
              >
                {jewel ? (
                  <span className="pj-dock__jewel" aria-hidden="true">
                    <span className="pj-dock__halo" />
                    <span className="pj-dock__ring" />
                    <span className="pj-dock__stone">
                      <Icon className="pj-dock__icon" strokeWidth={1.6} />
                    </span>
                  </span>
                ) : (
                  <Icon className="pj-dock__icon" strokeWidth={1.7} aria-hidden="true" />
                )}
                <span className="pj-dock__label">{bar[key] || title}</span>
                {burst?.index === index && (
                  <span key={burst.id} className="pj-dock__burst" aria-hidden="true">
                    {SPARKS.map((spark) => (
                      <i key={spark} style={{ "--spark": spark }} />
                    ))}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
