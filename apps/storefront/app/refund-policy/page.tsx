import { PolicyPage } from "@/components/policy-page";

export default function RefundPolicyPage() {
  return (
    <PolicyPage
      eyebrow="Policy"
      title="Refund policy."
      description="The client-provided policy summary is shown below and remains subject to final legal review."
      notice="Awaiting final legal approval. This summary does not waive any rights or remedies required by applicable consumer protection laws, including remedies for goods that are defective, damaged or incorrectly supplied."
      sections={[
        {
          heading: "Client-provided policy",
          content: "Saawariya has stated that it does not provide refunds. The final wording and any legally required remedies must be confirmed through legal review before this is treated as a final policy.",
        },
        {
          heading: "Product checks",
          content: "Every product is checked twice before dispatch.",
        },
        {
          heading: "Legal review",
          content: "No statutory rights or remedies are stated to be excluded. No refund processing timeline or additional exception has been supplied.",
        },
      ]}
    />
  );
}
