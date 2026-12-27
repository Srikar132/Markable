// Logo files from @lobehub/icons-static-svg 1.107.0 (MIT). The marks are trademarks of Anthropic and OpenAI, shown
// only to say which app is connected.
import claude from "@/assets/logos/claude.svg";
import openai from "@/assets/logos/openai.svg";
import type { AgentKind } from "@/lib/room";

const logos: Partial<Record<AgentKind, string>> = { claude, openai };

/** Marks a member as an AI assistant. Square, so it never looks like a person's dot. */
const AgentBadge = ({ kind, className = "h-4 w-4 text-[8px]" }: { kind: AgentKind; className?: string }) => (
  <span
    aria-hidden="true"
    className={`${className} grid shrink-0 place-items-center overflow-hidden rounded-[3px] font-sans font-bold leading-none ${
      logos[kind] ? "bg-white p-px" : "bg-[#7a8cff] text-white"
    }`}
  >
    {logos[kind] ? <img src={logos[kind]} alt="" className="h-full w-full" /> : "AI"}
  </span>
);

export default AgentBadge;
