import { ChevronDown } from "lucide-react";
import Section from "./Section";
import { FAQ } from "./content";

const Faq = () => (
  <Section id="faq" eyebrow="FAQ" title="Questions, answered">
    <div className="mx-auto max-w-3xl divide-y divide-border rounded-2xl border border-border bg-card">
      {FAQ.map((item) => (
        <details key={item.q} className="group px-6 py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium [&::-webkit-details-marker]:hidden">
            {item.q}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  </Section>
);

export default Faq;
