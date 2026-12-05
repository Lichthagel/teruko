import type { Virtualizer } from "@tanstack/virtual-core";

export type GalleryAnchor = { id: string; top: number };
type Page<T> = { edges: T[]; hasNextPage: boolean };

const historyKey = "terukoGallery";
const snapshots = new Map<number, { filters: string; anchor: GalleryAnchor; page: Page<unknown> }>();
let nextKey = 0;

export const captureGalleryAnchor = (
  event: MouseEvent,
  virtualizer: Pick<Virtualizer<Window, HTMLElement>, "getVirtualItems" | "scrollOffset" | "scrollRect">,
): GalleryAnchor | undefined => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || virtualizer.scrollOffset === null || !virtualizer.scrollRect) {
    return;
  }
  const offset = virtualizer.scrollOffset;
  const bottom = offset + virtualizer.scrollRect.height;
  let anchor: GalleryAnchor | undefined;
  for (const item of virtualizer.getVirtualItems()) {
    const top = item.start - offset;
    if (item.end > offset && item.start < bottom && (!anchor || top < anchor.top)) {
      anchor = {
        id: String(item.key),
        top,
      };
    }
  }
  return anchor;
};

export const saveGallery = <T>(anchor: GalleryAnchor | undefined, tags: readonly string[], sort: string, page: Page<T>) => {
  if (!anchor) {
    return;
  }

  const key = window.history.state?.[historyKey] ?? ++nextKey;
  window.history.replaceState({ ...window.history.state, [historyKey]: key }, "");
  snapshots.delete(key);
  snapshots.set(key, {
    filters: JSON.stringify([tags, sort]),
    anchor,
    page,
  });
  if (snapshots.size > 10) {
    snapshots.delete(snapshots.keys().next().value!);
  }
};

export const readGallery = <T>(tags: readonly string[], sort: string) => {
  if (typeof window === "undefined") {
    return;
  }
  const snapshot = snapshots.get(window.history.state?.[historyKey]);
  if (snapshot?.filters === JSON.stringify([tags, sort])) {
    return { anchor: snapshot.anchor, page: snapshot.page as Page<T> };
  }
};

export const restoreGalleryScroll = (
  virtualizer: Pick<Virtualizer<Window, HTMLElement>, "scrollToIndex" | "cancelScroll">,
  index: number,
) => {
  // Let the framework commit the gallery height before TanStack clamps the target offset.
  const frame = requestAnimationFrame(() => virtualizer.scrollToIndex(index, { align: "start", behavior: "instant" }));
  return () => {
    cancelAnimationFrame(frame);
    virtualizer.cancelScroll();
  };
};
