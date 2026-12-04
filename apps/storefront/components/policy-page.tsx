import { SimplePage } from "@/components/simple-page";

type PolicySection = {
  heading: string;
  content: string;
};

type PolicyPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  notice: string;
  sections: PolicySection[];
};

export function PolicyPage({ eyebrow, title, description, notice, sections }: PolicyPageProps) {
  return (
    <SimplePage eyebrow={eyebrow} title={title} description={description}>
      <div className="mt-10 max-w-3xl space-y-8 border-y border-wine-900/10 py-8 sm:py-10">
        <p role="note" className="border-l-2 border-gold-500 bg-ivory-100 px-4 py-4 text-sm leading-6 text-ink/70">
          {notice}
        </p>
        {sections.map(section => (
          <section key={section.heading}>
            <h2 className="font-display text-2xl text-wine-900">{section.heading}</h2>
            <p className="mt-2 text-sm leading-7 text-ink/65">{section.content}</p>
          </section>
        ))}
      </div>
    </SimplePage>
  );
}
