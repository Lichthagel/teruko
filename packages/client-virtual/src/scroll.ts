import type { Virtualizer } from "@tanstack/virtual-core";
import type { Page } from "./page.js";

export type GalleryAnchor = { id: string; top: number };

const historyKey = "terukoGallery";
const snapshots = new Map<number, { filters: string; anchor: GalleryAnchor; page: Page<unknown> }>();
let nextKey = 0;

export const captureGalleryAnchor = (event: MouseEvent): GalleryAnchor | undefined => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  const gallery = event.target instanceof Element && event.target.closest("[data-gallery]");
  if (!gallery) {
    return;
  }
  let anchor: GalleryAnchor | undefined;
  for (const card of gallery.querySelectorAll<HTMLElement>("[data-image-id]")) {
    const { top, bottom } = card.getBoundingClientRect();
    if (bottom > 0 && top < window.innerHeight && (!anchor || top < anchor.top)) {
      anchor = { id: card.dataset.imageId!, top };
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

export const hasGallerySnapshot = () =>
  typeof window !== "undefined" && snapshots.has(window.history.state?.[historyKey]);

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
