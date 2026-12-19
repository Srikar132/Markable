import { useEffect, useRef } from "react";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { markdown as markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, bracketMatching, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import * as Y from "yjs";
import type { Awareness } from "y-protocols/awareness";

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "hsl(var(--surface))", color: "hsl(var(--foreground))", fontSize: "13.5px" },
    ".cm-scroller": { fontFamily: "'JetBrains Mono', 'Courier New', monospace", lineHeight: "1.7", overflow: "auto" },
    ".cm-content": { padding: "10px 0", caretColor: "hsl(var(--primary))" },
    ".cm-line": { padding: "0 16px 0 10px" },
    "&.cm-focused": { outline: "none" },
    ".cm-gutters": {
      backgroundColor: "hsl(var(--surface))",
      color: "hsl(var(--muted-foreground) / 0.7)",
      border: "none",
      borderRight: "1px solid hsl(var(--border) / 0.5)",
    },
    ".cm-lineNumbers .cm-gutterElement": { padding: "0 10px 0 14px", minWidth: "36px" },
    ".cm-activeLine": { backgroundColor: "hsl(var(--foreground) / 0.04)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "hsl(var(--foreground))" },
    ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "hsl(var(--primary) / 0.32) !important",
    },
    ".cm-cursor": { borderLeftColor: "hsl(var(--primary))", borderLeftWidth: "2px" },
    ".cm-placeholder": { color: "hsl(var(--muted-foreground))" },
  },
  { dark: true },
);

const highlight = HighlightStyle.define([
  { tag: t.heading1, color: "#c77dff", fontStyle: "italic", fontWeight: "700" },
  { tag: [t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: "#c77dff", fontStyle: "italic" },
  { tag: t.strong, color: "#e8bf6a", fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic", color: "#d19a66" },
  { tag: t.strikethrough, textDecoration: "line-through", color: "#8b8b94" },
  { tag: t.link, color: "#6ea0ff" },
  { tag: t.url, color: "#6ea0ff", textDecoration: "underline" },
  { tag: t.monospace, color: "#6aab73" },
  { tag: t.quote, color: "#8b8b94", fontStyle: "italic" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "#7a7e85" },
]);

export type EditorSync = { ytext: Y.Text; awareness: Awareness };

const Editor = ({ sync, onCursor }: { sync: EditorSync; onCursor: (line: number, column: number) => void }) => {
  const host = useRef<HTMLDivElement>(null);
  const onCursorRef = useRef(onCursor);
  onCursorRef.current = onCursor;

  useEffect(() => {
    if (!host.current) return;

    const state = EditorState.create({
      doc: sync.ytext.toString(),
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        bracketMatching(),
        markdownLanguage(),
        syntaxHighlighting(highlight),
        theme,
        EditorView.lineWrapping,
        placeholder("# Start writing your markdown here…"),
        yCollab(sync.ytext, sync.awareness),
        keymap.of([...yUndoManagerKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            onCursorRef.current(line.number, head - line.from + 1);
          }
        }),
      ],
    });

    const editor = new EditorView({ state, parent: host.current });
    return () => editor.destroy();
  }, [sync]);

  return <div ref={host} className="editor-host h-full min-h-0 flex-1 overflow-hidden" />;
};

export default Editor;
