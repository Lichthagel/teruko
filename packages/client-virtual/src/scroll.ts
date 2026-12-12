import type { Virtualizer } from "@tanstack/virtual-core";
import type { ImageSort } from "models";
import type { Page } from "./page.js";

export type GalleryAnchor = { id: string; top: number };

const historyKey = "terukoGallery";
const detailKey = "terukoDetailGallery";
type GallerySnapshot = {
  filters: string;
  tags: readonly string[];
  sort: ImageSort;
  anchor: GalleryAnchor;
  page: Page<unknown>;
  returnTo?: string;
};
const snapshots = new Map<number, GallerySnapshot>();
let nextKey = 0;
let pendingSnapshotKey: number | undefined;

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

export const saveGallery = <T>(anchor: GalleryAnchor | undefined, tags: readonly string[], sort: ImageSort, page: Page<T>) => {
  if (!anchor) {
    return;
  }

  const key = window.history.state?.[historyKey] ?? ++nextKey;
  window.history.replaceState({ ...window.history.state, [historyKey]: key }, "");
  snapshots.delete(key);
  snapshots.set(key, {
    filters: JSON.stringify([tags, sort]),
    tags: [...tags],
    sort,
    anchor,
    page,
  });
  pendingSnapshotKey = key;
  if (snapshots.size > 10) {
    snapshots.delete(snapshots.keys().next().value!);
  }
};

export const readGalleryFilters = () => {
  if (typeof window === "undefined") {
    return;
  }
  const saved = snapshots.get(window.history.state?.[historyKey]);
  if (saved) {
    return {
      tags: [...saved.tags],
      sort: saved.sort,
    };
  }
};

export const readGallery = <T>(tags: readonly string[], sort: string) => {
  if (typeof window === "undefined") {
    return;
  }
  pendingSnapshotKey = undefined;
  const snapshot = snapshots.get(window.history.state?.[historyKey]);
  if (snapshot?.filters === JSON.stringify([tags, sort])) {
    return {
      anchor: snapshot.returnTo
        ? { id: snapshot.returnTo, top: 16 }
        : snapshot.anchor,
      page: snapshot.page as Page<T>,
    };
  }
};

export const getDetailGalleryKey = (): number | undefined => typeof window === "undefined"
  ? undefined
  : window.history.state?.[detailKey] ?? pendingSnapshotKey;

export const bindDetailGallery = (key: number | undefined) => {
  if (key === undefined || !snapshots.has(key)) {
    return;
  }
  // The router creates a new history entry on open and can replace its state on next/previous.
  if (window.history.state?.[detailKey] !== key) {
    window.history.replaceState({ ...window.history.state, [detailKey]: key }, "");
  }
  pendingSnapshotKey = key;
};

export const readActiveGallery = <T>(key: number | undefined) => {
  const snapshot = key === undefined
    ? undefined
    : snapshots.get(key);
  return snapshot
    ? {
        tags: snapshot.tags,
        sort: snapshot.sort,
        page: snapshot.page as Page<T>,
      }
    : undefined;
};

export const updateActiveGallery = <T>(key: number | undefined, page: Page<T>, returnTo?: string | number) => {
  const snapshot = key === undefined
    ? undefined
    : snapshots.get(key);
  if (!snapshot) {
    return;
  }
  snapshot.page = page;
  if (returnTo !== undefined) {
    snapshot.returnTo = String(returnTo);
  }
};

export const hasGallerySnapshot = () =>
  typeof window !== "undefined" && snapshots.has(window.history.state?.[historyKey]);

export const restoreGalleryScroll = (
  virtualizer: Pick<Virtualizer<Window, HTMLElement>, "scrollToIndex" | "cancelScroll">,
  index: number,
  anchorTop: number,
) => {
  let frame = 0;
  let remaining = 6;
  let active = true;
  const release = () => {
    window.removeEventListener("wheel", cancel);
    window.removeEventListener("touchstart", cancel);
    window.removeEventListener("keydown", cancel);
    window.removeEventListener("pointerdown", cancel);
  };
  const finish = () => {
    active = false;
    release();
  };
  const cancel = () => {
    if (!active) {
      return;
    }
    active = false;
    cancelAnimationFrame(frame);
    virtualizer.cancelScroll();
    release();
  };
  const restore = () => {
    frame = requestAnimationFrame(() => {
      if (!active) {
        return;
      }
      if (remaining === 6) {
        // Let the framework commit the gallery height before TanStack clamps the target offset.
        virtualizer.scrollToIndex(index, { align: "start", behavior: "instant" });
      }
      const card = document.querySelector<HTMLElement>(`[data-gallery] [data-index="${index}"]`);
      if (card) {
        window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - anchorTop, behavior: "instant" });
      }
      if (--remaining > 0) {
        restore();
      } else {
        finish();
      }
    });
  };
  window.addEventListener("wheel", cancel, { passive: true });
  window.addEventListener("touchstart", cancel, { passive: true });
  window.addEventListener("keydown", cancel);
  window.addEventListener("pointerdown", cancel);
  restore();
  return cancel;
};
