import type { CombinedError, OperationResult } from "@urql/svelte";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { GalleryAnchor, Page } from "client-virtual";
import type { ImageSort } from "models";
import { browser } from "$app/env";
import { createRequest, getContextClient } from "@urql/svelte";
import { Images } from "client-graphql/snippets";
import { mergeGalleryPage, readGallery, saveGallery, saveGalleryFilters } from "client-virtual";

const getRequest = (
  tags: readonly string[],
  sort: ImageSort,
  cursor: string | null = null,
) =>
  createRequest(
    Images,
    {
      tags,
      after: sort === "NEWEST" || sort === "RANDOM"
        ? cursor
        : null,
      before: sort === "OLDEST"
        ? cursor
        : null,
      first: sort === "NEWEST" || sort === "RANDOM"
        ? 20
        : null,
      last: sort === "OLDEST"
        ? 20
        : null,
      random: sort === "RANDOM",
    },
  );

export const useImages = (
  tags: () => readonly string[],
  sort: () => ImageSort,
) => {
  const client = getContextClient();

  let page = $state.raw<Page<ImagesResult["images"]["edges"][number]>>({ edges: [], hasNextPage: true });
  let filtersChanged = true;
  let mounted = false;
  let requestId = 0;
  let anchor = $state<GalleryAnchor>();

  let fetching = $state(false);
  let error = $state<CombinedError>();
  const images = $derived(page.edges.map(edge => edge.node));

  const handleChange = (res: OperationResult<ImagesResult, ImagesArgs>): void => {
    if (res.data) {
      const { before, after, last } = res.operation.variables;
      const { edges, pageInfo } = res.data.images;
      const previous = filtersChanged
? { edges: [], hasNextPage: true }
: page;
      page = mergeGalleryPage(previous, edges, last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage, last ? before : after);
      filtersChanged = false;
    }

    fetching = false;
    error = res.error;

    if (!res.error && !res.stale && sort() === "NEWEST") {
      resetTimeout();
    } else {
      cancelTimeout();
    }
  };

  const newQuery = (cursor?: string, refresh = false) => {
    const id = ++requestId;
    cancelTimeout();
    fetching = true;

    client
      .executeQuery(getRequest(tags(), sort(), cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
        if (id === requestId) {
          handleChange(res);
        }
      })
      .catch((queryError: CombinedError) => {
        if (id === requestId) {
          fetching = false;
          error = queryError;
        }
      });
  };

  const refresh = () => {
    if (fetching) {
      resetTimeout();
      return;
    }
    newQuery(undefined, true);
  };

  let timeoutId: ReturnType<typeof globalThis.setTimeout> | undefined;

  const cancelTimeout = () => {
    if (!browser) {
      return;
    }

    if (timeoutId) {
      globalThis.clearTimeout(timeoutId);
    }
  };

  const resetTimeout = () => {
    if (!browser) {
      return;
    }

    cancelTimeout();

    timeoutId = globalThis.setTimeout(refresh, 20_000);
  };

  $effect(() => {
    const currentTags = tags();
    const currentSort = sort();
    saveGalleryFilters(currentTags, currentSort);
    const saved = mounted
      ? undefined
      : readGallery<ImagesResult["images"]["edges"][number]>(currentTags, currentSort);
    mounted = true;
    anchor = saved?.anchor;
    if (saved) {
      page = saved.page;
      filtersChanged = false;
      if (currentSort === "NEWEST") {
        resetTimeout();
      }
    } else {
      filtersChanged = true;
      newQuery();
    }

    return () => {
      requestId++;
      cancelTimeout();
    };
  });

  const fetchMore = () => {
    const cursor = page.edges.at(-1)?.cursor;
    if (cursor && page.hasNextPage && !error && !fetching) {
      newQuery(cursor);
    }
  };

  return {
    get fetching() {
      return fetching;
    },
    get error() {
      return error;
    },
    get images() {
      return images;
    },
    get anchor() {
      return anchor;
    },
    saveScroll(anchor: GalleryAnchor | undefined) {
      saveGallery(anchor, tags(), sort(), page);
    },
    fetchMore,
  };
};
