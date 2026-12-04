import Image from "next/image";
import { SimplePage } from "@/components/simple-page";

const collections = [
  "Sarees",
  "Lehengas",
  "Dresses",
  "Bridal collections",
  "Silk collections",
];

export default function AboutPage() {
  return (
    <SimplePage
      eyebrow="Our story"
      title="Indian fashion, with a contemporary spirit."
      description="Saawariya is an Indian clothing brand offering a considered variety of Indian and ethnic clothing."
    >
      <div className="mt-10 flex flex-col items-start gap-5 border-y border-wine-900/10 py-6 sm:flex-row sm:items-center sm:gap-8">
        <Image
          src="/images/brand/saawariya-logo.png"
          alt="Official Saawariya logo"
          width={300}
          height={240}
          className="h-[96px] w-[120px] object-contain"
        />
        <p className="max-w-xl text-sm leading-7 text-ink/65">
          Saawariya brings Indian occasionwear and ethnic fashion together in a considered contemporary collection.
        </p>
      </div>
      <div className="mt-10 max-w-3xl space-y-8 border-y border-wine-900/10 py-8 sm:py-10">
        <section>
          <h2 className="font-display text-3xl text-wine-900">A wardrobe of expression</h2>
          <p className="mt-3 text-sm leading-7 text-ink/65">
            We appreciate the elegance, colour and versatility of Indian fashion. Our catalogue brings together
            sarees, lehengas, dresses, bridal collections and silk collections, with more products and categories
            to come.
          </p>
        </section>
        <section>
          <h2 className="font-display text-3xl text-wine-900">Collections to explore</h2>
          <ul className="mt-4 grid gap-3 text-sm text-ink/70 sm:grid-cols-2">
            {collections.map(collection => <li key={collection} className="border-b border-wine-900/10 pb-3">{collection}</li>)}
          </ul>
        </section>
        <section>
          <h2 className="font-display text-3xl text-wine-900">A final check before dispatch</h2>
          <p className="mt-3 text-sm leading-7 text-ink/65">
            Every product is checked twice before dispatch. Saawariya accepts both national and international
            orders; available destinations and delivery details are shared as they are confirmed.
          </p>
        </section>
      </div>
    </SimplePage>
  );
}
