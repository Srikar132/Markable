import Section from "./Section";
import { STEPS } from "./content";
import { StepExportArt, StepShareArt, StepWriteArt } from "./illustrations";

const ART = [StepWriteArt, StepShareArt, StepExportArt];

const HowItWorks = () => (
  <Section id="how-it-works" eyebrow="How it works" title="From first line to shared document in three steps">
    <ol className="grid gap-6 md:grid-cols-3">
      {STEPS.map((step, index) => {
        const Art = ART[index];
        return (
          <li key={step.title} className="relative rounded-2xl border border-border bg-card p-5">
            <span className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              0{index + 1}
            </span>
            <div className="h-40 rounded-xl bg-surface-raised p-2">
              <Art />
            </div>
            <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
          </li>
        );
      })}
    </ol>
  </Section>
);

export default HowItWorks;
