import LegalLayout from "@/pages/Legal/LegalLayout.jsx";

// How prices work here. The site publishes no price list, so this says so
// plainly and says how to get a quote; no figure is stated that is not true.
export const PRICING_UPDATED = "15 December 2026";

const SECTIONS = [
  {
    heading: "No fixed price list",
    paragraphs: [
      "Promise Jewels is a jewellery manufacturer and wholesaler. Our designs are made to order and sold in quantity to businesses, so the website does not show a price for each piece.",
    ],
  },
  {
    heading: "What a quote depends on",
    paragraphs: [
      "The price of an order depends on the design, the metal and its purity, the stones, the weight, the finish and the quantity.",
    ],
  },
  {
    heading: "How to get a price",
    paragraphs: [
      "Send an enquiry through the contact page, naming the collection or design you are interested in and the quantity you need. We reply with a written quote.",
      "A quote is valid only for the period stated in it, because metal and stone rates change.",
    ],
  },
  {
    heading: "Payment and delivery",
    paragraphs: [
      "Payment terms and delivery times are agreed with you in writing when an order is confirmed. Nothing can be paid for on this website.",
    ],
  },
];

export default function PricingPage() {
  return (
    <LegalLayout
      eyebrow="Pricing"
      title={
        <>
          How our <strong className="font-semibold">pricing</strong> works
        </>
      }
      intro="Prices are quoted for each enquiry. Here is how that works."
      sections={SECTIONS}
      updated={PRICING_UPDATED}
    />
  );
}
