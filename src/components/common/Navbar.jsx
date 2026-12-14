import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Crown, Gem, House, Info, Mail, Newspaper, Users } from "lucide-react";
import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { scrollToTop } from "@/utils/scroll.js";
import TopMenu from "./TopMenu.jsx";
import "./Navbar.css";

// The same pages, in the same order, as the desktop menu (TopMenu.jsx).
//
// `key` is the label's field in Admin > Editor > Header. The hrefs are NOT
// editable: they are routes (checked against AppRoutes.jsx).
// `also` lists other pages that light up the same button.
const MENU = [
  { key: "link1", title: "Home", href: "/", icon: House, also: ["/home-2"] },
  { key: "link2", title: "About", href: "/AboutPage", icon: Info },
  { key: "link3", title: "Our Team", href: "/our-team", icon: Users },
  { key: "link4", title: "Our Brand", href: "/our-brand", icon: Crown },
  { key: "link5", title: "Collections", href: "/our-collection", icon: Gem },
  { key: "link6", title: "Exhibition Highlights", href: "/Exhibition", icon: CalendarDays },
  { key: "link7", title: "Blog", href: "/blog", icon: Newspaper },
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

/** The site menu: the top menu on laptops, a floating glass bar on phones and tablets. */
export default function Navbar() {
  return (
    <>
      <TopMenu />
      <BottomBar />
    </>
  );
}

function BottomBar() {
  // Menu wording and colours from Admin > Editor > Header.
  const bar = useSectionContent("header", "bar", BAR);
  const { pathname } = useLocation();
  const current = activeIndex(pathname);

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
        top: item.offsetTop,
        height: item.offsetHeight,
        toward: !previous || previous.left === left ? previous?.toward : left > previous.left ? "right" : "left",
      }));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(listRef.current);
    itemRefs.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, [current]);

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
              style={{ left: lens.left, right: lens.right, top: lens.top, height: lens.height }}
            />
          )}
          {MENU.map(({ key, title, href, icon: Icon }, index) => (
            <li
              key={key}
              className="pj-dock__item"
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
                <Icon className="pj-dock__icon" strokeWidth={1.7} aria-hidden="true" />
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
