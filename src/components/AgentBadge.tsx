import type { AgentKind } from "@/lib/room";

const marks: Record<AgentKind, { letter: string; color: string }> = {
  claude: { letter: "C", color: "#d97757" },
  openai: { letter: "G", color: "#10a37f" },
  other: { letter: "AI", color: "#7a8cff" },
};

/** Marks a member as an AI assistant. Square, so it never looks like a person's dot. */
const AgentBadge = ({ kind, className = "h-4 w-4 text-[8px]" }: { kind: AgentKind; className?: string }) => (
  <span
    aria-hidden="true"
    className={`${className} grid shrink-0 place-items-center rounded-[3px] font-sans font-bold leading-none text-white`}
    style={{ background: marks[kind].color }}
  >
    {marks[kind].letter}
  </span>
);

export default AgentBadge;
