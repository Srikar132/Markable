import { useCallback, useEffect, useState } from "react";
import { MAIN_ID, fileNames, fileOrder, textFor, type RoomSession } from "@/lib/room";

export type FileEntry = { id: string; name: string };

export const MAX_FILES = 30;
export const sanitizeName = (raw: string) => raw.replace(/[\\/:*?"<>|.]/g, "").trim().slice(0, 60);

const readFiles = (session: RoomSession): FileEntry[] => {
  const names = fileNames(session.doc);
  const seen = new Set<string>();
  const usedNames = new Set<string>();
  const out: FileEntry[] = [];
  // Concurrent edits can list an id twice; the first occurrence wins.
  for (const id of fileOrder(session.doc).toArray()) {
    if (seen.has(id) || !names.has(id)) continue;
    seen.add(id);
    // Names come from other participants: never trust them (no path separators or dots), keep them unique.
    const base = sanitizeName(names.get(id) ?? "") || "untitled";
    let name = base;
    for (let n = 2; usedNames.has(name.toLowerCase()); n += 1) name = `${base}-${n}`;
    usedNames.add(name.toLowerCase());
    out.push({ id, name });
  }
  return out;
};

const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => (n % 36).toString(36)).join("");

/** The files of a session, kept live, with add / rename / delete. */
export function useFiles(session: RoomSession | null) {
  const [files, setFiles] = useState<FileEntry[]>([]);

  useEffect(() => {
    if (!session) {
      setFiles([]);
      return;
    }
    const update = () => setFiles(readFiles(session));
    update();
    const order = fileOrder(session.doc);
    const names = fileNames(session.doc);
    order.observe(update);
    names.observe(update);
    return () => {
      order.unobserve(update);
      names.unobserve(update);
    };
  }, [session]);

  const uniqueName = useCallback(
    (base: string, ignoreId?: string) => {
      const taken = new Set(files.filter((f) => f.id !== ignoreId).map((f) => f.name.toLowerCase()));
      if (!taken.has(base.toLowerCase())) return base;
      for (let n = 2; ; n += 1) if (!taken.has(`${base}-${n}`.toLowerCase())) return `${base}-${n}`;
    },
    [files],
  );

  const addFile = useCallback((): string | null => {
    if (!session || files.length >= MAX_FILES) return null;
    const id = newId();
    session.doc.transact(() => {
      fileNames(session.doc).set(id, uniqueName("untitled"));
      fileOrder(session.doc).push([id]);
    });
    return id;
  }, [session, files.length, uniqueName]);

  /** Returns the final name, or null when the name is empty or already used by another file. */
  const renameFile = useCallback(
    (id: string, raw: string): string | null => {
      const name = sanitizeName(raw);
      if (!session || !name) return null;
      if (files.some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase())) return null;
      fileNames(session.doc).set(id, name);
      return name;
    },
    [session, files],
  );

  const deleteFile = useCallback(
    (id: string) => {
      if (!session || files.length <= 1) return;
      session.doc.transact(() => {
        const order = fileOrder(session.doc);
        // Remove every listed occurrence (there can be duplicates after concurrent edits).
        for (let i = order.length - 1; i >= 0; i -= 1) if (order.get(i) === id) order.delete(i, 1);
        fileNames(session.doc).delete(id);
        const text = textFor(session.doc, id);
        text.delete(0, text.length);
      });
    },
    [session, files.length],
  );

  return { files, addFile, renameFile, deleteFile, mainId: MAIN_ID };
}
