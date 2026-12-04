import { SimplePage } from "@/components/simple-page";

export default function ShippingPage() {
  return (
    <SimplePage
      eyebrow="Shipping information"
      title="Shipping policy."
      description="Saawariya accepts national and international orders. The details below that require confirmation are clearly marked; no delivery promise is implied."
    >
      <div className="mt-10 max-w-3xl space-y-8 border-y border-wine-900/10 py-8 sm:py-10">
        <p role="note" className="border-l-2 border-gold-500 bg-ivory-100 px-4 py-4 text-sm leading-6 text-ink/70">
          Shipping charges, timelines, destination restrictions and tracking arrangements are awaiting client confirmation.
        </p>
        <section>
          <h2 className="font-display text-2xl text-wine-900">Domestic orders</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Domestic orders are accepted. Serviceable areas, shipping charges and estimated delivery information:
            <span className="font-medium text-wine-900"> awaiting confirmation from Saawariya.</span>
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-wine-900">International orders</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            International orders are accepted. The countries Saawariya can serve and any destination restrictions:
            <span className="font-medium text-wine-900"> awaiting confirmation.</span> This does not imply delivery to every country.
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-wine-900">Order processing</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Every product is checked twice before dispatch. Processing times, cut-off times and non-working days:
            <span className="font-medium text-wine-900"> awaiting confirmation.</span>
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-wine-900">Delivery and tracking</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Courier partners, delivery estimates and whether tracking is available:
            <span className="font-medium text-wine-900"> awaiting confirmation.</span> No delivery date or tracking service is promised here.
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-wine-900">Customs and import duties</h2>
          <p className="mt-2 text-sm leading-7 text-ink/60">
            Whether duties or taxes apply and who is responsible for them:
            <span className="font-medium text-wine-900"> awaiting client confirmation.</span>
          </p>
        </section>
      </div>
    </SimplePage>
  );
}
