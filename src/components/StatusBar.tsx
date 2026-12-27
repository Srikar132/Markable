import { Pencil } from "lucide-react";
import AgentBadge from "@/components/AgentBadge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Peer, RoomStatus } from "@/lib/room";

const statusLabel: Record<RoomStatus, { text: string; dot: string }> = {
  loading: { text: "Opening session…", dot: "bg-amber-400" },
  connecting: { text: "Connecting…", dot: "bg-amber-400" },
  connected: { text: "Live", dot: "bg-emerald-400" },
  disconnected: { text: "Offline · saved on this device, syncs when back", dot: "bg-amber-400" },
  missing: { text: "Session not found", dot: "bg-rose-400" },
  error: { text: "Offline", dot: "bg-rose-400" },
  locked: { text: "Password required", dot: "bg-amber-400" },
};

const StatusBar = ({
  roomCode,
  status,
  peers,
  me,
  line,
  column,
  lines,
  words,
  notice,
}: {
  roomCode: string;
  status: RoomStatus;
  peers: Peer[];
  me: { name: string; color: string };
  line: number;
  column: number;
  lines: number;
  words: number;
  notice: string;
}) => {
  const typing = peers.filter((peer) => peer.typing);
  const typingText =
    typing.length === 0
      ? ""
      : typing.length === 1
        ? `${typing[0].name} is typing…`
        : `${typing[0].name} and ${typing.length - 1} other${typing.length > 2 ? "s" : ""} are typing…`;

  return (
    <footer className="status-bar flex h-7 shrink-0 items-center justify-between gap-4 border-t border-border bg-background px-3 font-mono text-[11px] text-muted-foreground">
      <div className="flex min-w-0 items-center gap-4">
        {roomCode ? (
          <>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${statusLabel[status].dot}`} />
              {statusLabel[status].text}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex min-w-0 items-center hover:text-foreground" aria-label={`${peers.length + 1} online: show names`}>
                <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-background" style={{ background: me.color }} />
                {peers.slice(0, 5).map((peer) =>
                  peer.agent ? (
                    <AgentBadge key={peer.clientId} kind={peer.agent} className="-ml-1 h-3.5 w-3.5 text-[7px]" />
                  ) : (
                    <span key={peer.clientId} className="-ml-1 h-3.5 w-3.5 shrink-0 rounded-full border border-background" style={{ background: peer.color }} />
                  ),
                )}
                <span className="ml-1.5 shrink-0">{peers.length + 1} online</span>
                <span className="ml-1.5 hidden max-w-[16rem] truncate md:inline">
                  · {[`${me.name} (you)`, ...peers.map((peer) => peer.name)].join(", ")}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="max-h-64 overflow-y-auto">
                {[{ clientId: 0, color: me.color, name: `${me.name} (you)`, agent: undefined }, ...peers].map((person) => (
                  <DropdownMenuItem key={person.clientId}>
                    {person.agent ? (
                      <AgentBadge kind={person.agent} className="h-4 w-4 text-[8px]" />
                    ) : (
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: person.color }} />
                    )}
                    {person.name}
                    {person.agent && <span className="ml-auto pl-3 text-[10px] uppercase text-muted-foreground">AI</span>}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {typingText && (
              <span className="flex min-w-0 items-center gap-1.5 truncate text-foreground" role="status">
                <Pencil className="h-3 w-3 shrink-0 animate-pulse" style={{ color: typing[0].color }} />
                <span className="truncate">{typingText}</span>
              </span>
            )}
          </>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Local draft
          </span>
        )}
        {notice && <span className="truncate text-foreground" role="status">{notice}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span>{line}:{column}</span>
        <span className="hidden sm:inline">{lines} lines</span>
        <span className="hidden sm:inline">{words} words</span>
        <span className="hidden md:inline">Markdown</span>
        <span className="hidden md:inline">UTF-8</span>
      </div>
    </footer>
  );
};

export default StatusBar;
