import { PolicyPage } from "@/components/policy-page";

export default function CancellationPolicyPage() {
  return (
    <PolicyPage
      eyebrow="Policy"
      title="Cancellation policy."
      description="The client-provided policy summary is shown below and remains subject to final legal review."
      notice="Awaiting final legal approval. This summary does not waive any rights or remedies required by applicable law."
      sections={[
        {
          heading: "Client-provided policy",
          content: "Saawariya has stated that it does not accept cancellations. The circumstances, order stages and final handling process have not been supplied and require legal review.",
        },
        {
          heading: "Before publication",
          content: "The final policy must account for applicable consumer protection laws and any legally required remedies. No additional exceptions or timelines have been invented here.",
        },
      ]}
    />
  );
}
