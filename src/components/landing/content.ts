import { FileText, Users, Download, Lock, Clock, WifiOff, ListChecks, Link2, type LucideIcon } from "lucide-react";

export const SITE_URL = "https://markablee.vercel.app";

export const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#use-cases", label: "Use cases" },
  { href: "#faq", label: "FAQ" },
] as const;

export const STEPS = [
  {
    title: "Write in Markdown",
    text: "A fast CodeMirror editor with syntax highlighting, line numbers and multiple .md files per session.",
  },
  {
    title: "Share one link",
    text: "Every document lives at a short code. Send the link and everyone with it edits live, cursors included.",
  },
  {
    title: "Export or keep it",
    text: "Save a clean PDF, download Markdown, or sign in with Google to keep a session from ever expiring.",
  },
] as const;

export interface Feature {
  icon: LucideIcon;
  title: string;
  text: string;
}

export const FEATURES: Feature[] = [
  { icon: FileText, title: "Live preview", text: "GitHub-style rendering with code highlighting, tables, task lists and heading links as you type." },
  { icon: Users, title: "Real-time collaboration", text: "Yjs-powered sync with presence and cursors. No account needed to join or edit." },
  { icon: Download, title: "PDF and Markdown export", text: "One click to a print-ready PDF in a light theme, or a .md / .zip of every file." },
  { icon: Lock, title: "Password protection", text: "Lock a session with a password. Changing it signs everyone else out instantly." },
  { icon: Clock, title: "Expiry you control", text: "Sessions clean themselves up after 1 to 3 days idle, or never with a Google account." },
  { icon: WifiOff, title: "Works offline", text: "Your draft is saved on this device and syncs the moment you are back online." },
  { icon: ListChecks, title: "Clickable checkboxes", text: "Tick task-list items right in the preview and the Markdown updates for everyone." },
  { icon: Link2, title: "No sign-up wall", text: "Open the editor and start typing. Google sign-in is only for keeping sessions forever." },
];

export const USE_CASES = [
  { title: "Meeting notes", text: "Everyone types into the same page while the preview stays clean enough to share afterwards." },
  { title: "Docs and READMEs", text: "Draft, review and polish documentation together, then export it as Markdown or PDF." },
  { title: "Study and teaching", text: "Share a code with a class or study group and build notes and cheat sheets live." },
] as const;

export const FAQ = [
  {
    q: "What is Markable?",
    a: "Markable is a free online Markdown editor with live preview, real-time collaboration and PDF export. Open it in your browser and start writing, no sign-up needed.",
  },
  {
    q: "How do I collaborate with someone?",
    a: "Every session has a short code in its URL. Share the link or the code and anyone who opens it can edit the same document live.",
  },
  {
    q: "How long are sessions kept?",
    a: "By default a session is deleted after 24 hours without activity. In Settings you can choose 1, 2 or 3 days, or Never after signing in with Google.",
  },
  {
    q: "Why do I need Google to keep a session forever?",
    a: "A permanent session needs an owner so it cannot be abused or hijacked. Signing in with Google proves who owns it, and only that account can change its settings later. Guests never need to sign in.",
  },
  {
    q: "Can I protect a session with a password?",
    a: "Yes. Add a password in Settings and people need it to open the session. Passwords are stored hashed, never in plain text.",
  },
  {
    q: "How do I export to PDF?",
    a: "Use Export, then PDF. Markable opens your browser's print dialog with a clean, light layout. Choose Save as PDF.",
  },
  {
    q: "Is Markable free?",
    a: "Yes. The editor, sharing and exports are free to use.",
  },
] as const;
