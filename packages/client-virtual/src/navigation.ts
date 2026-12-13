import type { ImageSort } from "models";
import type { Page } from "./page.js";
import { canTransitionImage, detailImageLoaded, transitionImage } from "./image-transition.js";
import { mergeGalleryPage } from "./page.js";
import { getDetailGallery } from "./scroll.js";

type GalleryEdge = { cursor: string; node: { id: string | number; filename: string } };

export type ImageNavigationSnapshot = { loading: boolean; error: string; pendingImageId?: number };

export const createImageNavigation = <T extends GalleryEdge>(
  getId: () => number,
  navigate: (id: number) => unknown,
  loadNextPage: (tags: readonly string[], sort: ImageSort, cursor: string) => Promise<Page<T>>,
) => {
  let disposed = false;
  let generation = 0;
  let snapshot: ImageNavigationSnapshot = { loading: false, error: "" };
  const listeners = new Set<() => void>();
  const detail = getDetailGallery<T>();
  const gallery = detail?.snapshot;
  let pendingPage: { cursor: string; promise: Promise<Page<T>> } | undefined;
  let preload: { filename: string; image: HTMLImageElement; ready: Promise<boolean> } | undefined;
  let queuedDirection: "previous" | "next" | undefined;
  const getPosition = () => gallery?.page.edges.findIndex(edge => Number(edge.node.id) === getId()) ?? -1;
  const publish = (next: ImageNavigationSnapshot) => {
    snapshot = next;
    for (const listener of listeners) {
      listener();
    }
  };
  const getState = (progress = snapshot) => {
    const position = getPosition();
    return {
      ...progress,
      canPrevious: position > 0,
      canNext: position >= 0 && (position < (gallery?.page.edges.length ?? 0) - 1 || !!gallery?.page.hasNextPage),
    };
  };

  const imageSettled = (id: string | number) => {
    if (snapshot.pendingImageId === Number(id)) {
      publish({ ...snapshot, pendingImageId: undefined });
    }
  };

  const loadAfter = (cursor: string) => {
    if (pendingPage?.cursor === cursor) {
      return pendingPage.promise;
    }
    const promise = loadNextPage(gallery!.tags, gallery!.sort, cursor).catch((error: unknown) => {
      if (pendingPage?.promise === promise) {
        pendingPage = undefined;
      }
      throw error;
    });
    pendingPage = { cursor, promise };
    return promise;
  };

  const prepareImage = (filename: string) => {
    if (preload?.filename !== filename) {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = `/img/${filename}`;
      preload = {
        filename,
        image,
        ready: image.decode().then(() => true, () => false),
      };
    }
    return preload.ready;
  };

  const preloadNext = async (id = getId()) => {
    const position = gallery?.page.edges.findIndex(edge => Number(edge.node.id) === id) ?? -1;
    if (!gallery || disposed || position < 0) {
      return;
    }
    const { page } = gallery;
    let next = page.edges[position + 1];
    const cursor = page.edges.at(-1)?.cursor;
    if (!next && page.hasNextPage && cursor) {
      try {
        const nextPage = await loadAfter(cursor);
        next = mergeGalleryPage(page, nextPage.edges, nextPage.hasNextPage, cursor).edges[position + 1];
      } catch {
        // Explicit navigation can retry a failed speculative request.
        return;
      }
    }
    if (next && !disposed && (id === getId() || String(id) === gallery.returnTo)) {
      void prepareImage(next.node.filename);
    }
  };

  const move = async (direction: "previous" | "next") => {
    if (!gallery || disposed) {
      return;
    }
    if (snapshot.loading) {
      queuedDirection = direction;
      return;
    }

    const position = getPosition();
    const target = position + (direction === "previous"
      ? -1
      : 1);
    if (position < 0 || target < 0 || (target >= gallery.page.edges.length && !gallery.page.hasNextPage)) {
      return;
    }

    publish({ ...snapshot, loading: true, error: "" });
    const currentId = getId();
    const requestGeneration = generation;
    const active = () => !disposed && generation === requestGeneration;
    const { page, returnTo } = gallery;
    let error = "";
    try {
      if (target >= page.edges.length) {
        const cursor = page.edges.at(-1)?.cursor;
        if (!cursor) {
          throw new Error("Unable to load the next image.");
        }
        const nextPage = await loadAfter(cursor);
        if (!active() || currentId !== getId()) {
          return;
        }
        gallery.page = mergeGalleryPage(page, nextPage.edges, nextPage.hasNextPage, cursor);
      }

      const image = gallery.page.edges[target]?.node;
      if (!image) {
        return;
      }
      const id = Number(image.id);
      const go = async () => {
        if (active() && currentId === getId()) {
          gallery.returnTo = String(id);
          publish({ ...snapshot, pendingImageId: id });
          await navigate(id);
          if (active()) {
            detail.bind();
          }
        }
      };
      let animate = false;
      if (canTransitionImage()) {
        // Wait while the current image is still interactive, before taking any snapshots.
        let timeout: number | undefined;
        try {
          animate = await Promise.race([
            prepareImage(image.filename),
            new Promise<false>((resolve) => {
              timeout = window.setTimeout(resolve, 5000, false);
            }),
          ]);
        } finally {
          window.clearTimeout(timeout);
        }
      }
      if (!active() || currentId !== getId()) {
        return;
      }
      if (animate) {
        await transitionImage(id, go);
      } else {
        await go();
      }
      if (active() && gallery.returnTo === String(id)) {
        void preloadNext(id);
      }
    } catch {
      if (active()) {
        gallery.returnTo = returnTo;
        error = "Unable to load the image. Please try again.";
      }
    } finally {
      if (active()) {
        publish({
          loading: false,
          error,
          pendingImageId: error ? undefined : snapshot.pendingImageId,
        });
        const queued = queuedDirection;
        queuedDirection = undefined;
        if (queued && !error) {
          void move(queued);
        }
      }
    }
  };

  return {
    getSnapshot: () => snapshot,
    getState,
    isImageLoading: (id: string | number | undefined, progress = snapshot) => progress.pendingImageId === Number(id),
    imageLoaded: (id: string | number, element: HTMLImageElement) => {
      detailImageLoaded(id, element);
      imageSettled(id);
    },
    imageSettled,
    subscribe: (listener: () => void) => {
      disposed = false;
      detail?.bind();
      listeners.add(listener);
      void preloadNext();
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
      if (!direction || getPosition() < 0) {
        return;
      }
      event.preventDefault();
      void move(direction);
    },
    dispose: () => {
      disposed = true;
      generation++;
      pendingPage = undefined;
      preload = undefined;
      queuedDirection = undefined;
      snapshot = { loading: false, error: "" };
      listeners.clear();
    },
  };
};
