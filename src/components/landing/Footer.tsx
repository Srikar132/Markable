import { Link } from "react-router-dom";
import { NAV_LINKS } from "./content";

const Footer = () => (
  <footer className="border-t border-border px-6 py-10">
    <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
      <Link to="/?home" className="flex items-center gap-2.5" aria-label="Markable home">
        <img src="/markable.svg" alt="" className="h-7 w-7" width={28} height={28} loading="lazy" />
        <span className="font-semibold">Markable</span>
      </Link>
      <nav aria-label="Footer" className="flex flex-wrap justify-center gap-6 text-sm text-muted-foreground">
        {NAV_LINKS.map((link) => (
          <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">
            {link.label}
          </a>
        ))}
      </nav>
      <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground sm:items-end">
        <p className="flex gap-4">
          <Link to="/privacy" className="transition-colors hover:text-foreground">Privacy Policy</Link>
          <Link to="/terms" className="transition-colors hover:text-foreground">Terms of Service</Link>
        </p>
        <p>© {new Date().getFullYear()} Markable. Write in Markdown, share with clarity.</p>
      </div>
    </div>
  </footer>
);

export default Footer;
