import type { Virtualizer } from "@tanstack/virtual-core";
import type { ImageSort } from "models";
import type { Page } from "./page.js";

export type GalleryAnchor = { id: string; top: number };

const historyKey = "terukoGallery";
const filtersKey = "terukoGalleryFilters";
const detailKey = "terukoDetailGallery";
type GallerySnapshot<T = unknown> = {
  tags: readonly string[];
  sort: ImageSort;
  anchor: GalleryAnchor;
  page: Page<T>;
  returnTo?: string;
};
const snapshots = new Map<string, GallerySnapshot>();
let pendingSnapshotKey: string | undefined;

export const captureGalleryAnchor = (event: MouseEvent, defaultPrevented = event.defaultPrevented): GalleryAnchor | undefined => {
  if (defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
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

  // History survives reloads, while the snapshot map does not.
  const key = crypto.getRandomValues(new Uint32Array(4)).join("-");
  snapshots.delete(window.history.state?.[historyKey]);
  window.history.replaceState({ ...window.history.state, [historyKey]: key }, "");
  snapshots.set(key, {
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

export const saveGalleryFilters = (tags: readonly string[], sort: ImageSort) => {
  if (typeof window === "undefined") {
    return;
  }
  const filters = {
    tags: [...tags],
    sort,
  };
  window.history.replaceState({ ...window.history.state, [filtersKey]: filters }, "");
};

export const readGalleryFilters = (): { tags: string[]; sort: ImageSort } | undefined => {
  if (typeof window !== "undefined") {
    return window.history.state?.[filtersKey];
  }
};

export const readGallery = <T>(tags: readonly string[], sort: string) => {
  if (typeof window === "undefined") {
    return;
  }
  pendingSnapshotKey = undefined;
  const snapshot = snapshots.get(window.history.state?.[historyKey]);
  if (snapshot?.sort === sort && JSON.stringify(snapshot.tags) === JSON.stringify(tags)) {
    return {
      anchor: snapshot.returnTo
        ? { id: snapshot.returnTo, top: 16 }
        : snapshot.anchor,
      page: snapshot.page as Page<T>,
    };
  }
};

export const getDetailGallery = <T>() => {
  if (typeof window === "undefined") {
    return;
  }
  const key = window.history.state?.[detailKey] ?? pendingSnapshotKey;
  const snapshot = snapshots.get(key) as GallerySnapshot<T> | undefined;
  if (!snapshot) {
    return;
  }
  return {
    snapshot,
    // Routers may replace the history state when moving between images.
    bind() {
      if (window.history.state?.[detailKey] !== key) {
        window.history.replaceState({ ...window.history.state, [detailKey]: key }, "");
      }
      pendingSnapshotKey = key;
    },
  };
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
  const deadline = performance.now() + 1000;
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
    frame = requestAnimationFrame((now) => {
      if (!active) {
        return;
      }
      const card = document.querySelector<HTMLElement>(`[data-gallery] [data-index="${index}"]`);
      if (card) {
        virtualizer.cancelScroll();
        window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - anchorTop, behavior: "instant" });
        if (--remaining === 0) {
          finish();
          return;
        }
      }
      if (now >= deadline) {
        cancel();
        return;
      }
      // The first jump can be clamped to the old gallery height before the resized layout commits.
      if (!card) {
        virtualizer.scrollToIndex(index, { align: "start", behavior: "instant" });
      }
      restore();
    });
  };
  window.addEventListener("wheel", cancel, { passive: true });
  window.addEventListener("touchstart", cancel, { passive: true });
  window.addEventListener("keydown", cancel);
  window.addEventListener("pointerdown", cancel);
  restore();
  return cancel;
};
