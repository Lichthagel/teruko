import type { Page } from "./page.js";
import { mergeGalleryPage } from "./page.js";
import { bindDetailGallery, getDetailGalleryKey, readActiveGallery, updateActiveGallery } from "./scroll.js";

type GalleryEdge = { cursor: string; node: { id: string | number } };
type ActiveGallery<T> = { tags: readonly string[]; sort: string; page: Page<T> };
type GalleryPage<T> = { edges: T[]; hasNextPage: boolean };

export type ImageNavigationSnapshot = { loading: boolean; error: string };

export const createImageNavigation = <T extends GalleryEdge>(
  getId: () => number,
  navigate: (id: number) => unknown,
  loadNextPage: (gallery: ActiveGallery<T>) => Promise<GalleryPage<T>>,
) => {
  let disposed = false;
  let generation = 0;
  let snapshot: ImageNavigationSnapshot = { loading: false, error: "" };
  const listeners = new Set<() => void>();
  const key = getDetailGalleryKey();
  const getGallery = () => readActiveGallery<T>(key);
  const getPosition = (edges: T[]) => edges.findIndex(edge => Number(edge.node.id) === getId());
  const publish = (next: ImageNavigationSnapshot) => {
    snapshot = next;
    for (const listener of listeners) {
      listener();
    }
  };
  const getState = (progress = snapshot) => {
    const gallery = getGallery();
    const position = gallery
      ? getPosition(gallery.page.edges)
      : -1;
    return {
      ...progress,
      canPrevious: !progress.loading && position > 0,
      canNext: !progress.loading && position >= 0 && (position < (gallery?.page.edges.length ?? 0) - 1 || !!gallery?.page.hasNextPage),
    };
  };

  const move = async (direction: "previous" | "next") => {
    const gallery = getGallery();
    if (!gallery || disposed || snapshot.loading) {
      return;
    }

    const position = getPosition(gallery.page.edges);
    const target = position + (direction === "previous"
      ? -1
      : 1);
    if (position < 0 || target < 0 || (target >= gallery.page.edges.length && !gallery.page.hasNextPage)) {
      return;
    }

    publish({ loading: true, error: "" });
    const currentId = getId();
    const requestGeneration = generation;
    const active = () => !disposed && generation === requestGeneration;
    let page = gallery.page;
    try {
      if (target >= page.edges.length) {
        const cursor = page.edges.at(-1)?.cursor;
        if (!cursor) {
          throw new Error("Unable to load the next image.");
        }
        const nextPage = await loadNextPage(gallery);
        if (!active() || currentId !== getId()) {
          return;
        }
        page = mergeGalleryPage(page, nextPage.edges, nextPage.hasNextPage, cursor);
        updateActiveGallery(key, page);
        if (target >= page.edges.length) {
          throw new Error("No new images returned. Try again.");
        }
      }

      const image = page.edges[target]?.node;
      if (image && active() && currentId === getId()) {
        updateActiveGallery(key, page, image.id);
        try {
          await navigate(Number(image.id));
          if (active()) {
            bindDetailGallery(key);
          }
        } catch (error) {
          updateActiveGallery(key, page, currentId);
          throw error;
        }
      }
    } catch {
      if (active()) {
        publish({ loading: false, error: "Unable to load the image. Please try again." });
      }
    } finally {
      if (active()) {
        publish({ ...snapshot, loading: false });
      }
    }
  };

  return {
    getSnapshot: () => snapshot,
    getState,
    subscribe: (listener: () => void) => {
      disposed = false;
      bindDetailGallery(key);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    previous: () => move("previous"),
    next: () => move("next"),
    keydown: (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (event.composedPath().some(target => target instanceof HTMLElement
        && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable || target.getAttribute("role") === "textbox"))) {
        return;
      }
      const direction = event.key === "ArrowLeft"
        ? "previous"
        : event.key === "ArrowRight"
          ? "next"
          : undefined;
      if (!direction || getPosition(getGallery()?.page.edges ?? []) < 0) {
        return;
      }
      event.preventDefault();
      void move(direction);
    },
    dispose: () => {
      disposed = true;
      generation++;
      snapshot = { loading: false, error: "" };
      listeners.clear();
    },
  };
};
