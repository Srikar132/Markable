import { useState } from "react";
import { Link } from "react-router-dom";
import { randomCode } from "@/lib/room";

const LandingPage = () => {
  const [editorPath] = useState(() => `/${randomCode()}`);
  return (
  <div className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link to="/?home" className="flex items-center gap-3" aria-label="Markable home">
          <img src="/markable.svg" alt="" className="h-9 w-9" />
          <span className="text-lg font-semibold tracking-tight">Markable</span>
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          <a href="#features" className="hidden text-muted-foreground transition-colors hover:text-foreground sm:inline">
            Features
          </a>
          <Link to={editorPath} className="border border-border px-4 py-2 transition-colors hover:bg-accent">
            Open editor
          </Link>
        </nav>
      </div>
    </header>

    <main>
      <section className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-16 sm:py-24 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-28">
        <div>
          <p className="mb-6 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            <span className="h-1.5 w-1.5 bg-primary" />
            A focused Markdown workspace
          </p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Write clearly.
            <br />
            <span className="text-primary">Share beautifully.</span>
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
            Draft in Markdown, see every detail as it takes shape, and share a polished read-only preview or export a PDF.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to={editorPath} className="inline-flex items-center gap-3 bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85">
              Start writing
              <span aria-hidden="true">→</span>
            </Link>
            <a href="#features" className="border border-border px-5 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
              Explore features
            </a>
          </div>
          <div className="mt-12 grid max-w-lg grid-cols-3 border-y border-border py-4">
            <div className="pr-3">
              <p className="text-sm font-medium">Live</p>
              <p className="mt-1 text-xs text-muted-foreground">Markdown preview</p>
            </div>
            <div className="border-l border-border px-4">
              <p className="text-sm font-medium">Private</p>
              <p className="mt-1 text-xs text-muted-foreground">Local drafts</p>
            </div>
            <div className="border-l border-border pl-4">
              <p className="text-sm font-medium">Portable</p>
              <p className="mt-1 text-xs text-muted-foreground">Share or export</p>
            </div>
          </div>
        </div>

        <div className="border border-border bg-surface shadow-2xl shadow-black/20">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 bg-primary" />
              DOCUMENT PREVIEW
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">notes.md</span>
          </div>
          <div className="grid min-h-[330px] sm:grid-cols-2">
            <div className="border-b border-border p-5 font-mono text-xs leading-6 text-muted-foreground sm:border-b-0 sm:border-r">
              <p className="text-primary"># Project notes</p>
              <p className="mt-3">Write ideas in plain text.</p>
              <p className="mt-3 text-foreground">## Next steps</p>
              <p>- [x] Define the brief</p>
              <p>- [ ] Share a preview</p>
              <p className="mt-3">```ts</p>
              <p className="pl-3">const idea = "clear";</p>
              <p>```</p>
            </div>
            <div className="p-6 sm:p-7">
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Rendered output</p>
              <h2 className="mt-5 border-b border-border pb-3 text-2xl font-semibold tracking-tight">Project notes</h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">Write ideas in plain text.</p>
              <h3 className="mt-6 text-base font-semibold">Next steps</h3>
              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2"><span className="grid h-3.5 w-3.5 place-items-center border border-primary bg-primary text-[10px] text-primary-foreground">✓</span> Define the brief</p>
                <p className="flex items-center gap-2"><span className="h-3.5 w-3.5 border border-muted-foreground" /> Share a preview</p>
              </div>
              <pre className="mt-5 overflow-hidden border border-border bg-background px-3 py-2 font-mono text-xs text-primary">const idea = "clear";</pre>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-y border-border bg-surface">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-14 sm:grid-cols-3 sm:py-16">
          <article>
            <p className="font-mono text-xs text-primary">01 / WRITE</p>
            <h2 className="mt-4 text-lg font-semibold">Stay in the flow</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">A calm editor with a live preview keeps your attention on the words.</p>
          </article>
          <article className="sm:border-l sm:border-border sm:pl-8">
            <p className="font-mono text-xs text-primary">02 / SHARE</p>
            <h2 className="mt-4 text-lg font-semibold">Write together, live</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Every document lives at its own short link. Share it, or type any code in the URL to open or create a session; everyone edits live.</p>
          </article>
          <article className="sm:border-l sm:border-border sm:pl-8">
            <p className="font-mono text-xs text-primary">03 / EXPORT</p>
            <h2 className="mt-4 text-lg font-semibold">Take it with you</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Save a clean PDF for sharing, printing, or keeping offline.</p>
          </article>
        </div>
      </section>
    </main>

    <footer className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 text-xs text-muted-foreground">
      <Link to="/?home" className="font-medium text-foreground">Markable</Link>
      <span>Write in Markdown. Share with clarity.</span>
    </footer>
  </div>
  );
};

export default LandingPage;
