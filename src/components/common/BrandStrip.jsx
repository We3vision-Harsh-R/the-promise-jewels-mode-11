import useSectionContent from "@/features/page-content/hooks/usePageContent.js";
import { typeStyle } from "@/features/page-content/typeStyle.js";

// The name as written at the centre of the home hero (Admin > Editor > Home).
const NAME = { titleTop: "Promise Jewels", titleTopColor: "#0E4238" };

/**
 * Phones and tablets: the frosted strip the company name settles into once a
 * page is scrolled past its hero. The hero that renders it decides when it
 * shows, by taking `opacity-0` off.
 */
export default function BrandStrip({ ref }) {
  const text = useSectionContent("home", "hero", NAME);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[9000] group hidden h-[52px] items-center justify-center opacity-0 max-[1025px]:flex"
    >
      {/* The name takes over from the flying one at once; only the frosted bar
          behind it eases in, so the hand-over does not pop. */}
      <span className="absolute inset-0 border-b border-black/5 bg-white/65 backdrop-blur-xl backdrop-saturate-150 [transition:opacity_0.45s_ease] group-[.opacity-0]:[opacity:0]" />
      <span
        style={{ color: text.titleTopColor, ...typeStyle(text, "titleTop") }}
        className="relative m-0 font-heading uppercase leading-none whitespace-nowrap !text-[min(5.04vw,28px)] !tracking-[1px] !font-normal"
      >
        {text.titleTop}
      </span>
    </div>
  );
}
