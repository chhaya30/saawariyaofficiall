import { SimplePage } from "@/components/simple-page";

export default function ShippingPage() {
  return (
    <SimplePage
      eyebrow="Helpful information"
      title="Shipping & returns."
      description="Confirmed shipping and returns information will be published here once the details have been provided by Saawariya."
    >
      <div className="mt-10 max-w-2xl space-y-6 border-y border-wine-900/10 py-8">
        <section>
          <h2 className="font-display text-2xl text-wine-900">Shipping</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Shipping fees, delivery estimates, and serviceable locations: [details to be provided by the Saawariya team].
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-wine-900">Returns & exchanges</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Return and exchange eligibility, timelines, and process: [policy details to be provided by the Saawariya team].
          </p>
        </section>
      </div>
    </SimplePage>
  );
}
