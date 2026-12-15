import { Textarea } from "@/components/ui/textarea";

const Editor = ({
  markdown,
  setMarkdown,
}: {
  markdown: string;
  setMarkdown: React.Dispatch<React.SetStateAction<string>>;
}) => {
  const wordCount = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
  const lineCount = markdown ? markdown.split("\n").length : 0;

  return (
    <div className="editor-panel flex h-full flex-col overflow-hidden bg-surface">
      {/* Panel label */}
      <div className="panel-label flex shrink-0 items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-primary"></span>
          <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Editor
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{lineCount} lines</span>
          <span>{wordCount} words</span>
        </div>
      </div>

      {/* Textarea */}
      <Textarea
        className="h-full w-full flex-1 resize-none rounded-none border-none bg-surface p-5 text-sm leading-relaxed text-foreground shadow-none outline-none
          font-['JetBrains_Mono',_'Courier_New',_monospace]
          sm:p-6 placeholder:text-muted-foreground
          focus-visible:ring-0 focus-visible:ring-offset-0
          focus:border-none focus:outline-none
          caret-primary selection:bg-primary/30"
        value={markdown}
        onChange={(e) => setMarkdown(e.target.value)}
        placeholder="# Start writing your markdown here...&#10;&#10;**Bold**, *italic*, `code`, and more."
        spellCheck={false}
      />
    </div>
  );
};

export default Editor;
