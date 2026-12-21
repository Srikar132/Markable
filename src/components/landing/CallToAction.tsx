import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const CallToAction = ({ editorPath }: { editorPath: string }) => (
  <section className="px-6 pb-20">
    <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/25 via-card to-card px-6 py-16 text-center sm:py-20">
      <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Your next document is one click away</h2>
      <p className="mx-auto mt-4 max-w-xl text-base text-muted-foreground">No account, no install. Open the editor and share the link when you are ready.</p>
      <Link to={editorPath} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85">
        Open the editor
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  </section>
);

export default CallToAction;
