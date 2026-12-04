import { PolicyPage } from "@/components/policy-page";

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      eyebrow="Draft policy"
      title="Privacy policy."
      description="This page is a structure for review, not a complete privacy notice."
      notice="Awaiting client information and legal review. Complete and approve this notice before publication; no data-handling commitments are made by these placeholders."
      sections={[
        {
          heading: "Who is responsible for personal information",
          content: "Client/legal review required: confirm the responsible legal entity, business address, jurisdiction and privacy contact details.",
        },
        {
          heading: "Information collected",
          content: "Client/legal review required: identify the personal information collected, its sources and whether any sensitive information is involved.",
        },
        {
          heading: "How information is used and shared",
          content: "Client/legal review required: document each purpose, applicable legal basis, recipients and any service providers or disclosures.",
        },
        {
          heading: "International transfers",
          content: "Client/legal review required: confirm whether information is transferred internationally and what disclosures or safeguards apply.",
        },
        {
          heading: "Retention and security",
          content: "Client/legal review required: specify retention periods or criteria and describe only verified security practices.",
        },
        {
          heading: "Choices, rights and contact",
          content: "Client/legal review required: confirm applicable privacy rights, how to exercise them and any complaint or regulator contact process.",
        },
        {
          heading: "Cookies and similar technologies",
          content: "Client/legal review required: confirm which cookies, analytics or similar technologies are used and how visitors can manage them.",
        },
      ]}
    />
  );
}
