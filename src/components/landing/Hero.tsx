import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { HeroGlow } from "./illustrations";

const Hero = ({ editorPath }: { editorPath: string }) => (
  <section className="relative overflow-hidden px-6 pb-8 pt-16 sm:pt-24">
    <HeroGlow />
    <div className="mx-auto max-w-4xl text-center">
      <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Free online Markdown editor · No sign-up
      </p>
      <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
        Write Markdown.
        <br />
        <span className="bg-gradient-to-r from-primary to-sky-400 bg-clip-text text-transparent">Collaborate live.</span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
        A fast Markdown editor with live preview, real-time shared sessions and one-click PDF export. Open it, write, and share a link.
      </p>
      <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
        <Link to={editorPath} className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85">
          Start writing free
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <a href="#how-it-works" className="rounded-lg border border-border px-6 py-3 text-sm font-medium transition-colors hover:bg-accent">
          See how it works
        </a>
      </div>
    </div>

    <figure className="mx-auto mt-16 max-w-6xl">
      <div className="rounded-2xl border border-border bg-card/60 p-2 shadow-2xl shadow-black/40 sm:p-3">
        <img
          src="/landing/editor.jpg"
          alt="Markable editor showing Markdown source on the left and the rendered preview on the right"
          width={1440}
          height={870}
          className="w-full rounded-lg"
          fetchPriority="high"
        />
      </div>
    </figure>
  </section>
);

export default Hero;
