import { Link } from "react-router-dom";
import UserButton from "@/components/UserButton";
import { NAV_LINKS } from "./content";

const Navbar = ({ editorPath }: { editorPath: string }) => (
  <header className="sticky top-0 z-30 px-4 pt-4">
    <div className="mx-auto flex max-w-6xl items-center justify-between rounded-xl border border-border bg-background/80 px-4 py-2.5 shadow-lg shadow-black/20 backdrop-blur">
      <Link to="/?home" className="flex items-center gap-2.5" aria-label="Markable home">
        <img src="/markable.svg" alt="" className="h-8 w-8" width={32} height={32} />
        <span className="text-base font-semibold tracking-tight">Markable</span>
      </Link>
      <nav aria-label="Primary" className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
        {NAV_LINKS.map((link) => (
          <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">
            {link.label}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-2 sm:gap-3">
        <UserButton showSignIn />
        <Link to={editorPath} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85">
          Open editor
        </Link>
      </div>
    </div>
  </header>
);

export default Navbar;
