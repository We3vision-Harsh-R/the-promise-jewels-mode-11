import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Crown, Gem, House, Info, Mail, Menu, Newspaper, Sparkles, Users, X } from "lucide-react";
import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { scrollToTop } from "@/utils/scroll.js";
import "./Navbar.css";

// The bar holds the three pages a visitor comes for; the rest open from "Menu".
//
// `key` is the label's field in Admin > Editor > Header. The hrefs are NOT
// editable: they are routes (checked against AppRoutes.jsx).
const BAR_PAGES = [
  { key: "link1", title: "Home", href: "/", icon: House },
  { key: "link5", title: "Collections", href: "/our-collection", icon: Gem },
  { key: "link8", title: "Contact Us", href: "/contact", icon: Mail },
];

const MORE_PAGES = [
  { key: "link2", title: "About", href: "/AboutPage", icon: Info },
  { key: "link3", title: "Our Team", href: "/our-team", icon: Users },
  { key: "link4", title: "Our Brand", href: "/our-brand", icon: Crown },
  { key: "link6", title: "Exhibition Highlights", href: "/Exhibition", icon: CalendarDays },
  { key: "link7", title: "Blog", href: "/blog", icon: Newspaper },
  { key: "home2", title: "Home 2", href: "/home-2", icon: Sparkles },
];

// Bundled labels and shades — the fallback, and the keys this bar reads.
const BAR = {
  linkColor: "#F7F3EA",
  linkHoverColor: "#C9A15A",
  background: "#01383B",
  ...Object.fromEntries([...BAR_PAGES, ...MORE_PAGES].map((item) => [item.key, item.title])),
};

const MENU_BUTTON = BAR_PAGES.length;
const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];

// The router ignores case and a trailing slash, so this does too.
const normalise = (path) => path.toLowerCase().replace(/\/+$/, "") || "/";

const isOn = (pathname, href) => {
  const path = normalise(pathname);
  const base = normalise(href);
  return path === base || (base !== "/" && path.startsWith(`${base}/`));
};

/** The site menu: a small glass bar floating at the bottom of every page. */
export default function Navbar() {
  // Menu wording and colours from Admin > Editor > Header.
  const bar = useSectionContent("header", "bar", BAR);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // Phones and tablets: scrolling down tucks the bar away, scrolling up brings it back.
  const [hidden, setHidden] = useState(false);

  // The "Menu" button lights up for every page that lives inside it.
  const onBar = BAR_PAGES.findIndex((item) => isOn(pathname, item.href));
  const inMore = MORE_PAGES.some((item) => isOn(pathname, item.href));
  const current = open || inMore ? MENU_BUTTON : onBar;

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

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      // A few pixels of slack, so a resting finger does not make the bar flicker.
      if (Math.abs(y - last) < 6) return;
      setHidden(y > last && y > 80);
      setOpen(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setHidden(false), [pathname]);

  // The popup closes on a new page, a press outside it, or Escape.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onPress = (event) => !dockRef.current.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // A soft light on the glass that follows the mouse.
  const handlePointerMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--dock-light", `${event.clientX - box.left}px`);
  };

  const spark = (index) => setBurst((previous) => ({ index, id: (previous?.id ?? 0) + 1 }));

  const handleClick = (event, href, index) => {
    spark(index);
    setOpen(false);

    // Pressing the button for the page you are already on takes you to its top.
    if (normalise(pathname) !== normalise(href)) return;
    event.preventDefault();
    scrollToTop();
  };

  const sparks = (index) =>
    burst?.index === index && (
      <span key={burst.id} className="pj-dock__burst" aria-hidden="true">
        {SPARKS.map((n) => (
          <i key={n} style={{ "--spark": n }} />
        ))}
      </span>
    );

  const itemRef = (index) => (el) => {
    itemRefs.current[index] = el;
  };

  const MenuIcon = open ? X : Menu;

  return (
    <div
      ref={dockRef}
      className="pj-dock"
      data-hidden={hidden || undefined}
      style={{
        "--dock-bg": bar.background,
        "--dock-fg": bar.linkColor,
        "--dock-accent": bar.linkHoverColor,
      }}
    >
      {/* The popup lines up with the right edge of the bar, over "Menu". */}
      <div className="pj-dock__stack">
        {open && (
          <ul id="pj-dock-more" className="pj-dock__more" aria-label="More pages" data-lenis-prevent>
            {MORE_PAGES.map(({ key, title, href, icon: Icon }) => (
              <li key={key}>
                <Link
                  to={href}
                  className="pj-dock__row"
                  aria-current={isOn(pathname, href) ? "page" : undefined}
                  onClick={(event) => handleClick(event, href, MENU_BUTTON)}
                >
                  <Icon strokeWidth={1.7} aria-hidden="true" />
                  <span>{bar[key] || title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <nav className="pj-dock__glass" aria-label="Main" onPointerMove={handlePointerMove}>
          <ul ref={listRef} className="pj-dock__list">
            {lens && (
              <li
                aria-hidden="true"
                className="pj-dock__lens"
                data-toward={lens.toward}
                style={{ left: lens.left, right: lens.right }}
              />
            )}
            {BAR_PAGES.map(({ key, title, href, icon: Icon }, index) => (
              <li key={key} className="pj-dock__item" style={{ "--dock-order": index }} ref={itemRef(index)}>
                <Link
                  to={href}
                  className="pj-dock__link"
                  data-active={index === current || undefined}
                  aria-current={index === onBar ? "page" : undefined}
                  onClick={(event) => handleClick(event, href, index)}
                >
                  <Icon className="pj-dock__icon" strokeWidth={1.7} aria-hidden="true" />
                  <span className="pj-dock__label">{bar[key] || title}</span>
                  {sparks(index)}
                </Link>
              </li>
            ))}
            <li className="pj-dock__item" style={{ "--dock-order": MENU_BUTTON }} ref={itemRef(MENU_BUTTON)}>
              <button
                type="button"
                className="pj-dock__link"
                data-active={current === MENU_BUTTON || undefined}
                aria-expanded={open}
                aria-controls="pj-dock-more"
                onClick={() => {
                  spark(MENU_BUTTON);
                  setOpen((value) => !value);
                }}
              >
                <MenuIcon className="pj-dock__icon" strokeWidth={1.7} aria-hidden="true" />
                <span className="pj-dock__label">Menu</span>
                {sparks(MENU_BUTTON)}
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
