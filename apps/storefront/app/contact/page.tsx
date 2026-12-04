import { SimplePage } from "@/components/simple-page";

export default function ContactPage() {
  return (
    <SimplePage
      eyebrow="We're here"
      title="Contact Saawariya."
      description="Customer contact details have not yet been provided. Please check back once our support channel is available."
    >
      <div className="mt-10 max-w-2xl border-y border-wine-900/10 py-8">
        <h2 className="font-display text-2xl text-wine-900">Customer support</h2>
        <p className="mt-2 text-sm leading-7 text-ink/60">
          Email: [customer support email to be provided]
        </p>
        <p className="mt-2 text-sm leading-7 text-ink/60">
          Phone or business address: [provide details only if these are intended to be published]
        </p>
      </div>
    </SimplePage>
  );
}
