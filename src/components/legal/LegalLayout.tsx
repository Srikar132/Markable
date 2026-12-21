import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { LEGAL_UPDATED } from "@/lib/site";
import { useSeo } from "@/lib/seo";

/** Shared frame for the privacy policy and terms: readable column, logo, cross links. */
export const LegalLayout = ({ title, children }: { title: string; children: ReactNode }) => {
  useSeo({ index: true });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link to="/?home" className="flex items-center gap-2.5" aria-label="Markable home">
            <img src="/markable.svg" alt="" className="h-7 w-7" width={28} height={28} />
            <span className="font-semibold tracking-tight">Markable</span>
          </Link>
          <Link to="/?home" className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-10 space-y-10">{children}</div>
      </main>
      <footer className="border-t border-border px-6 py-8">
        <nav aria-label="Legal" className="mx-auto flex max-w-3xl flex-wrap justify-center gap-6 text-sm text-muted-foreground">
          <Link to="/privacy" className="transition-colors hover:text-foreground">Privacy Policy</Link>
          <Link to="/terms" className="transition-colors hover:text-foreground">Terms of Service</Link>
        </nav>
      </footer>
    </div>
  );
};

export const LegalSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
    <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground [&_a]:text-primary [&_a:hover]:underline [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
      {children}
    </div>
  </section>
);
