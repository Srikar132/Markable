import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { MAX_FILES, type FileEntry } from "@/lib/files";

const FileTabs = ({
  files,
  activeId,
  onSelect,
  onAdd,
  onRename,
  onDelete,
}: {
  files: FileEntry[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => string | null;
  onRename: (id: string, name: string) => string | null;
  onDelete: (id: string) => void;
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) input.current?.select();
  }, [editingId]);

  const startEdit = (file: FileEntry) => {
    setEditingId(file.id);
    setDraft(file.name);
    setBad(false);
  };

  const commit = (file: FileEntry) => {
    if (draft.trim() === file.name) {
      setEditingId(null);
      return;
    }
    if (onRename(file.id, draft) === null) {
      setBad(true); // empty or already used: stay in edit mode
      return;
    }
    setEditingId(null);
  };

  return (
    <div className="flex min-w-0 items-stretch overflow-x-auto" role="tablist" aria-label="Files">
      {files.map((file) => {
        const active = file.id === activeId;
        return (
          <div
            key={file.id}
            role="tab"
            aria-selected={active}
            className={`group flex shrink-0 items-center gap-2 border-b-2 px-3 ${
              active ? "file-tab border-primary text-foreground" : "border-transparent text-muted-foreground hover:bg-accent/40 hover:text-foreground"
            }`}
          >
            <span className="font-mono text-[10px] font-bold text-primary">M↓</span>
            {editingId === file.id ? (
              <span className="flex items-center font-mono text-[13px]">
                <input
                  ref={input}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setBad(false);
                  }}
                  onBlur={() => commit(file)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commit(file);
                    else if (event.key === "Escape") setEditingId(null);
                  }}
                  aria-label="File name"
                  aria-invalid={bad}
                  spellCheck={false}
                  maxLength={60}
                  style={{ width: `${Math.max(draft.length, 4) + 1}ch` }}
                  className={`bg-transparent outline-none ${bad ? "text-rose-300" : "text-foreground"}`}
                />
                <span className="text-muted-foreground">.md</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelect(file.id)}
                onDoubleClick={() => startEdit(file)}
                title="Double-click to rename"
                className="py-2 font-mono text-[13px]"
              >
                {file.name}.md
              </button>
            )}
            {files.length > 1 && editingId !== file.id && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete ${file.name}.md for everyone in this session?`)) onDelete(file.id);
                }}
                aria-label={`Delete ${file.name}.md`}
                className="grid h-4 w-4 place-items-center rounded-sm text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus:opacity-100 group-hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => {
          const id = onAdd();
          if (id) {
            onSelect(id);
            setEditingId(id);
            setDraft("untitled");
            setBad(false);
          }
        }}
        disabled={files.length >= MAX_FILES}
        aria-label="New file"
        title="New file"
        className="grid w-9 shrink-0 place-items-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
};

export default FileTabs;
