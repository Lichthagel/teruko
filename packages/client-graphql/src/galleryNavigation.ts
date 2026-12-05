import type { Client } from "@urql/core";
import type { ImagesResult } from "./snippets/index.js";
import { mergeGalleryPage, readActiveGallery, updateActiveGallery } from "client-virtual";
import { Images } from "./snippets/index.js";

type Edge = ImagesResult["images"]["edges"][number];

export type ImageNavigationSnapshot = { loading: boolean; error: string };

export const createImageNavigation = (
  client: Client,
  getId: () => number,
  navigate: (id: number) => unknown,
) => {
  let disposed = false;
  let generation = 0;
  let snapshot: ImageNavigationSnapshot = { loading: false, error: "" };
  const listeners = new Set<() => void>();
  const getGallery = () => readActiveGallery<Edge>();
  const getPosition = (edges: Edge[]) => edges.findIndex(edge => Number(edge.node.id) === getId());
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
        const oldest = gallery.sort === "OLDEST";
        const cursor = page.edges.at(-1)?.cursor;
        if (!cursor) {
          throw new Error("Unable to load the next image.");
        }
        const result = await client.query(Images, {
          tags: gallery.tags,
          after: oldest ? null : cursor,
          before: oldest ? cursor : null,
          first: oldest ? null : 20,
          last: oldest ? 20 : null,
          random: gallery.sort === "RANDOM",
        }, {
          requestPolicy: gallery.sort === "RANDOM"
            ? "network-only"
            : "cache-first",
        }).toPromise();
        if (!active() || currentId !== getId()) {
          return;
        }
        if (result.error) {
          throw result.error;
        }
        if (!result.data) {
          throw new Error("Unable to load the next image.");
        }

        const { edges, pageInfo } = result.data.images;
        page = mergeGalleryPage(
          page,
          edges,
          oldest ? pageInfo.hasPreviousPage : pageInfo.hasNextPage,
          cursor,
        );
        updateActiveGallery(page);
        if (target >= page.edges.length) {
          throw new Error("No new images returned. Try again.");
        }
      }

      const image = page.edges[target]?.node;
      if (image && active() && currentId === getId()) {
        updateActiveGallery(page, image.id);
        await navigate(Number(image.id));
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
