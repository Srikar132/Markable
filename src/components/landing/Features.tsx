import Section from "./Section";
import { FEATURES } from "./content";

const Features = () => (
  <Section
    id="features"
    eyebrow="Features"
    title="Everything you need to write and share Markdown"
    intro="Focused tools, no clutter. Each one works without an account."
  >
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {FEATURES.map(({ icon: Icon, title, text }) => (
        <li key={title} className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/15 text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
        </li>
      ))}
    </ul>
  </Section>
);

export default Features;
