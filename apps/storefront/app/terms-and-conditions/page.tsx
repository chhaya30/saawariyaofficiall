import { PolicyPage } from "@/components/policy-page";

export default function TermsAndConditionsPage() {
  return (
    <PolicyPage
      eyebrow="Draft terms"
      title="Terms & conditions."
      description="This page is a structure for client and legal review, not a complete agreement."
      notice="Awaiting client information and legal approval. These placeholders are not operative terms and must be completed before publication."
      sections={[
        {
          heading: "Business identity and applicable terms",
          content: "Client/legal review required: provide the legal business name, registered address, operating jurisdiction and the parties these terms apply to.",
        },
        {
          heading: "Products, prices and availability",
          content: "Client/legal review required: confirm the terms for product information, pricing, availability, corrections and any applicable taxes.",
        },
        {
          heading: "Orders and payment",
          content: "Client/legal review required: confirm when an order is accepted and the applicable order and payment terms. No payment-provider terms are stated here.",
        },
        {
          heading: "Shipping and international orders",
          content: "Refer to the Shipping Policy for confirmed information. Charges, delivery estimates, destination restrictions, customs and import duties remain subject to client confirmation.",
        },
        {
          heading: "Returns, cancellations and refunds",
          content: "The client-provided policy summaries require legal review. Final terms must account for applicable consumer protection laws and legally required remedies.",
        },
        {
          heading: "Intellectual property and website use",
          content: "Client/legal review required: confirm ownership and permitted use of website content, brand assets and other intellectual property.",
        },
        {
          heading: "Liability, disputes and governing law",
          content: "Client/legal review required: have qualified counsel draft terms that comply with applicable law. No jurisdiction or liability limitation is assumed here.",
        },
        {
          heading: "Contact",
          content: "Saawariya's published contact details are available on the Contact Us page.",
        },
      ]}
    />
  );
}
