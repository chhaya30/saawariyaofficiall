import { SimplePage } from "@/components/simple-page";
import { Mail, MessageCircle, Phone } from "lucide-react";

export default function ContactPage() {
  return (
    <SimplePage
      eyebrow="Customer care"
      title="Contact Saawariya."
      description="For questions about Saawariya, reach us through the contact details below."
    >
      <section aria-label="Contact options" className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
        <a href="tel:8879870657" className="group border border-wine-900/15 p-6 transition hover:border-gold-500">
          <Phone aria-hidden="true" size={20} className="text-gold-500" strokeWidth={1.5} />
          <h2 className="mt-5 font-display text-2xl text-wine-900">Call us</h2>
          <p className="mt-2 text-sm text-ink/65">8879870657</p>
          <span className="mt-5 inline-block text-[10px] font-semibold uppercase tracking-[.16em] text-wine-900">Call Saawariya</span>
        </a>
        <a href="mailto:Saawariyaofficall@gmail.com" className="group border border-wine-900/15 p-6 transition hover:border-gold-500">
          <Mail aria-hidden="true" size={20} className="text-gold-500" strokeWidth={1.5} />
          <h2 className="mt-5 font-display text-2xl text-wine-900">Email us</h2>
          <p className="mt-2 break-all text-sm text-ink/65">Saawariyaofficall@gmail.com</p>
          <span className="mt-5 inline-block text-[10px] font-semibold uppercase tracking-[.16em] text-wine-900">Write to Saawariya</span>
        </a>
        <div className="border border-wine-900/15 p-6 sm:col-span-2">
          <MessageCircle aria-hidden="true" size={20} className="text-gold-500" strokeWidth={1.5} />
          <h2 className="mt-5 font-display text-2xl text-wine-900">WhatsApp</h2>
          <p className="mt-2 text-sm text-ink/65">8879870657</p>
          <p className="mt-3 text-xs leading-6 text-ink/55">
            The direct WhatsApp link is pending confirmation of the international calling code. No code has been assumed.
          </p>
        </div>
      </section>
    </SimplePage>
  );
}
