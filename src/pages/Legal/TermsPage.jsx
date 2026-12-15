import LegalLayout from "@/pages/Legal/LegalLayout.jsx";

// Plain-language terms for a website that shows jewellery and takes enquiries
// (nothing is sold or paid for on the site). Kept in this file so the server
// can describe the same page to crawlers — see agentReady.pages.ts.
export const TERMS_UPDATED = "15 December 2026";

const SECTIONS = [
  {
    heading: "Using this website",
    paragraphs: [
      "By using this website you agree to these terms. If you do not agree, please do not use it.",
      "The website shows the collections, brands and exhibitions of Promise Jewels Pvt. Ltd. and lets you send a business enquiry. It is not an online shop: nothing can be bought or paid for here.",
    ],
  },
  {
    heading: "Products and information",
    paragraphs: [
      "We take care that the descriptions and photographs are accurate, but colours, finish and design details can differ from what a screen shows, and a collection may change or be withdrawn without notice.",
      "Nothing on the website is an offer to sell. A sale exists only when we confirm an order with you in writing.",
    ],
  },
  {
    heading: "Prices and orders",
    paragraphs: [
      "Prices are not listed on the website. They are quoted for each enquiry, as described on the pricing page.",
    ],
  },
  {
    heading: "Your enquiries and personal information",
    paragraphs: [
      "When you send an enquiry we receive the details you type into the form: your name, email address, phone number, company, address and message. We use them to answer you and to follow up on your enquiry, and for nothing else.",
      "We do not sell your details. You can ask us to correct or delete them at any time by writing to the email address below.",
    ],
  },
  {
    heading: "Our content",
    paragraphs: [
      "The text, photographs, logos and designs on this website belong to Promise Jewels Pvt. Ltd. or its brands. You may view them and share a link to the site, but you may not copy, change or reuse them commercially without our written permission.",
    ],
  },
  {
    heading: "Links to other sites",
    paragraphs: [
      "The website links to other sites, such as our social media pages. We are not responsible for their content or how they handle your information.",
    ],
  },
  {
    heading: "Limits of our responsibility",
    paragraphs: [
      "The website is provided as it is. We do not promise that it will always be available or free of errors, and we are not liable for any loss that comes from using it or from relying on its content, to the extent the law allows.",
    ],
  },
  {
    heading: "Changes and governing law",
    paragraphs: [
      "We may change these terms from time to time; the date below shows the latest version. They are governed by the laws of India, and the courts at Surat, Gujarat, can decide any dispute about them.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalLayout
      eyebrow="Legal"
      title={
        <>
          Terms of <strong className="font-semibold">Use</strong>
        </>
      }
      intro="The rules for using the Promise Jewels website, in plain words."
      sections={SECTIONS}
      updated={TERMS_UPDATED}
    />
  );
}
