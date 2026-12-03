import type { CombinedError, OperationResult } from "@urql/svelte";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { ImageSort } from "models";
import { browser } from "$app/env";
import { createRequest, getContextClient } from "@urql/svelte";
import { galleryState, mergeGalleryPage } from "client-graphql/gallery";
import { Images } from "client-graphql/snippets";
import { onMount } from "svelte";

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

  const savedState = galleryState(tags(), sort());
  let edges: ImagesResult["images"]["edges"] = $state(savedState.edges);
  let hasNextPage = $state(savedState.hasNextPage);
  let disposed = false;

  let fetching = $state(false);
  let error = $state<CombinedError>();
  const images = $derived(edges.map(edge => edge.node));

  const handleChange = (res: OperationResult<ImagesResult, ImagesArgs>): void => {
    if (res.data) {
      const { before, after, last } = res.operation.variables;
      const next = mergeGalleryPage(savedState, res.data.images, last ? before : after, !!last);
      savedState.edges = next.edges;
      savedState.hasNextPage = next.hasNextPage;
      edges = next.edges;
      hasNextPage = next.hasNextPage;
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
    fetching = true;

    const requested = savedState;
    client
      .executeQuery(getRequest(tags(), sort(), cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
 if (!disposed && savedState === requested)
handleChange(res);
})
      .catch((error) => {
        console.error(error);
      });
  };

  const refresh = () => {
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

  onMount(() => {
    if (savedState.edges.length === 0)
newQuery();
    else if (sort() === "NEWEST")
resetTimeout();
    return () => {
      disposed = true;
      cancelTimeout();
     };
  });

  const fetchMore = () => {
    if (!fetching && hasNextPage && !error) {
      newQuery(edges.at(-1)?.cursor, false);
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
    fetchMore,
  };
};
