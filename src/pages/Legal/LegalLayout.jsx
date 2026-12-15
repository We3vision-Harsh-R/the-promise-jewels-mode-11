import { Link } from "react-router-dom";
import Footer from "@/components/common/Footer.jsx";
import usePublicSettings from "@/features/settings/hooks/usePublicSettings.js";

/**
 * The shared shape of the plain text pages (Terms, Pricing): a heading, numbered
 * sections of ordinary paragraphs, and the site footer. The words themselves live
 * in each page's own file.
 */
export default function LegalLayout({ eyebrow, title, intro, sections, updated }) {
  const { contact } = usePublicSettings();

  return (
    <>
      <main className="w-full bg-white px-[8%] pb-[80px] pt-[160px] max-[991px]:px-[40px] max-[479px]:px-[6%] max-[479px]:pt-[120px]">
        <div className="mx-auto max-w-[820px]">
          <span className="mb-[16px] flex items-center gap-[12px]">
            <span className="h-px w-[34px] bg-[#C9A15A]" />
            <span className="font-ticker text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-[#C9A15A]">
              {eyebrow}
            </span>
          </span>

          <h1 className="m-0 font-ticker text-[2.8rem] font-light leading-[1.2] text-[#01383B] max-[479px]:text-[2rem]">
            {title}
          </h1>

          <p className="mt-[16px] font-ticker text-[1.05rem] leading-[1.75] text-[#2F6B6B]">{intro}</p>

          {sections.map((section, index) => (
            <section key={section.heading} className="mt-[34px]">
              <h2 className="m-0 font-ticker text-[1.25rem] font-semibold text-[#01383B]">
                {index + 1}. {section.heading}
              </h2>
              {section.paragraphs.map((text) => (
                <p key={text} className="mt-[10px] font-ticker text-[1rem] leading-[1.75] text-[#2F6B6B]">
                  {text}
                </p>
              ))}
            </section>
          ))}

          <section className="mt-[34px]">
            <h2 className="m-0 font-ticker text-[1.25rem] font-semibold text-[#01383B]">Contact</h2>
            <p className="mt-[10px] font-ticker text-[1rem] leading-[1.75] text-[#2F6B6B]">
              Questions about this page? Write to{" "}
              <a className="text-[#0B5B5D] underline" href={`mailto:${contact.email}`}>
                {contact.email}
              </a>{" "}
              or use the{" "}
              <Link className="text-[#0B5B5D] underline" to="/contact">
                enquiry form
              </Link>
              .
            </p>
          </section>

          <p className="mt-[34px] font-ticker text-[0.85rem] text-[#6B8E8E]">Last updated: {updated}</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
