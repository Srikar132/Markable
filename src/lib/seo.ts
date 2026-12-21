import { useEffect } from "react";

const setMeta = (name: string, content: string) => {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.name = name;
    document.head.appendChild(tag);
  }
  tag.content = content;
};

/**
 * Landing page is indexable. Session pages (`/<code>`) are private working documents: keep them out of search.
 * index.html ships the indexable defaults so crawlers that skip JavaScript still see them.
 */
export function useSeo({ index }: { index: boolean }) {
  useEffect(() => {
    setMeta("robots", index ? "index, follow, max-image-preview:large" : "noindex, nofollow");
  }, [index]);
}
