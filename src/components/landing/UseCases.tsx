import Section from "./Section";
import { USE_CASES } from "./content";

const UseCases = () => (
  <Section id="use-cases" eyebrow="Use cases" title="Built for the way people actually write together">
    <div className="grid gap-6 md:grid-cols-3">
      {USE_CASES.map((item) => (
        <article key={item.title} className="rounded-2xl border border-border bg-gradient-to-b from-card to-surface p-6">
          <h3 className="text-lg font-semibold">{item.title}</h3>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.text}</p>
        </article>
      ))}
    </div>
  </Section>
);

export default UseCases;
