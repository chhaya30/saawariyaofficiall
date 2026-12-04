import { PolicyPage } from "@/components/policy-page";

export default function ReturnsPolicyPage() {
  return (
    <PolicyPage
      eyebrow="Policy"
      title="Returns policy."
      description="The client-provided policy summary is shown below and remains subject to final legal review."
      notice="Awaiting final legal approval. This summary does not waive any rights or remedies required by applicable consumer protection laws, including remedies for goods that are defective, damaged or incorrectly supplied."
      sections={[
        {
          heading: "Client-provided policy",
          content: "Saawariya has stated that it does not accept returns. The final wording and handling process require legal review before publication as a binding policy.",
        },
        {
          heading: "Product checks",
          content: "Every product is checked twice before dispatch.",
        },
        {
          heading: "Legal review",
          content: "Any final policy must preserve applicable statutory rights and legally required remedies. No additional exceptions or timelines have been supplied.",
        },
      ]}
    />
  );
}
