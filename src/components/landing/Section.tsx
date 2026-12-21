import type { ReactNode } from "react";

interface SectionProps {
  id?: string;
  eyebrow: string;
  title: string;
  intro?: string;
  children: ReactNode;
}

/** Shared section frame: eyebrow pill, centered heading, optional intro. */
const Section = ({ id, eyebrow, title, intro, children }: SectionProps) => (
  <section id={id} className="scroll-mt-24 px-6 py-20 sm:py-24">
    <div className="mx-auto max-w-6xl">
      <div className="mx-auto max-w-2xl text-center">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          {eyebrow}
        </p>
        <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        {intro && <p className="mt-4 text-base leading-7 text-muted-foreground">{intro}</p>}
      </div>
      <div className="mt-12">{children}</div>
    </div>
  </section>
);

export default Section;
