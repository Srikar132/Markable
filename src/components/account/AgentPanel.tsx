import { useCallback, useEffect, useState } from "react";
import { Bot, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { RoomError, createAgent, fetchAgents, mcpUrl, removeAgent, setAgentAccess, type AgentAccess, type AgentKey } from "@/lib/room";

const smallButton = "h-8 rounded-none border border-border px-2.5 text-xs hover:bg-accent";

const CopyBlock = ({ label, value }: { label: string; value: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Button
          variant="ghost"
          className={smallButton}
          aria-label={`Copy ${label}`}
          onClick={async () => setCopied(await copyText(value))}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <code className="block whitespace-pre-wrap break-all border border-border bg-surface p-2 font-mono text-[11px]">{value}</code>
    </div>
  );
};

/** Keys for AI apps, and which permanent sessions each one may open. */
const AgentPanel = ({ sessions, onSessionExpired }: { sessions: string[]; onSessionExpired: () => void }) => {
  const [agents, setAgents] = useState<AgentKey[] | null>(null);
  const [max, setMax] = useState(5);
  const [label, setLabel] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError("");
      try {
        await action();
        const result = await fetchAgents();
        setAgents(result.agents);
        setMax(result.max);
      } catch (e) {
        if (e instanceof RoomError && e.status === 401) onSessionExpired();
        else setError(e instanceof RoomError ? e.message : "Something went wrong. Check your connection.");
      } finally {
        setBusy(false);
      }
    },
    [onSessionExpired],
  );

  // Also reloads when a session stops being permanent, which removes it from every key.
  const sessionList = sessions.join(" ");
  useEffect(() => {
    void run(async () => undefined);
  }, [run, sessionList]);

  const url = mcpUrl();

  return (
    <section>
      <h1 className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
        AI connections
      </h1>
      <p className="mb-3 text-xs text-muted-foreground">
        Make one key per AI app, then choose what it can open. Whatever it reads is sent to that app&apos;s provider. Don&apos;t give one
        key both a private session and one that others can write in.
      </p>

      <div className="space-y-2">
        {agents?.map((agent) => (
          <div key={agent.id} className="border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm">
                {agent.label}
                <span className="ml-2 text-xs text-muted-foreground">
                  {agent.lastUsedAt ? `used ${new Date(agent.lastUsedAt).toLocaleDateString()}` : "never used"}
                </span>
              </span>
              <Button variant="ghost" disabled={busy} className={`${smallButton} text-rose-300`} onClick={() => void run(() => removeAgent(agent.id))}>
                Remove key
              </Button>
            </div>
            {sessions.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">Keep a session forever to choose it here.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 border-t border-border pt-2">
                {sessions.map((code) => {
                  const grant = agent.sessions.find((item) => item.code === code);
                  return (
                    <li key={code} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate font-mono text-xs">{code}</span>
                      <select
                        aria-label={`Access of ${agent.label} to ${code}`}
                        value={grant ? (grant.canWrite ? "write" : "read") : "none"}
                        disabled={busy}
                        onChange={(e) => void run(() => setAgentAccess(agent.id, code, e.target.value as AgentAccess))}
                        className="h-8 border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                      >
                        <option value="none">No access</option>
                        <option value="read">Read</option>
                        <option value="write">Read and edit</option>
                      </select>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>

      {agents && agents.length < max && (
        <form
          className="mt-3 flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              setToken((await createAgent(label)).token);
              setLabel("");
            });
          }}
        >
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={40}
            placeholder="Name, e.g. My Claude"
            aria-label="Key name"
            className="h-8 min-w-0 flex-1 border border-border bg-background px-2 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
          />
          <Button type="submit" disabled={busy} className="h-8 rounded-none px-3 text-xs">
            Create key
          </Button>
        </form>
      )}

      {token && (
        <div className="mt-3 space-y-2 border border-amber-400/40 p-3">
          <p className="text-xs text-amber-300">Copy now. The key is not shown again. Anyone who has it can use this connection.</p>
          <CopyBlock
            label="Claude Code command"
            value={`claude mcp add --transport http markable ${url} --header "Authorization: Bearer ${token}"`}
          />
          <p className="text-xs text-muted-foreground">Claude web or desktop: add a custom connector with this URL and request header.</p>
          <CopyBlock label="Server URL" value={url} />
          <CopyBlock label="Authorization header" value={`Bearer ${token}`} />
          <Button variant="ghost" className={smallButton} onClick={() => setToken("")}>
            Done
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}
    </section>
  );
};

export default AgentPanel;
