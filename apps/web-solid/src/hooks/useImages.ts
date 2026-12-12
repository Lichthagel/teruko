import type { CombinedError, OperationResult } from "@urql/core";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { GalleryAnchor, Page } from "client-virtual";
import type { ImageSort } from "models";
import type { Accessor } from "solid-js";
import { createRequest } from "@urql/core";
import { urqlClient } from "client-graphql";
import { Images } from "client-graphql/snippets";
import { mergeGalleryPage, readGallery, saveGallery } from "client-virtual";
import { createEffect, createMemo, createSignal } from "solid-js";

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

export const useImages = (tags: Accessor<readonly string[]>, sort: Accessor<ImageSort>) => {
  const [fetching, setFetching] = createSignal(false);
  const [error, setError] = createSignal<CombinedError>();

  const [page, setPage] = createSignal<Page<ImagesResult["images"]["edges"][number]>>({ edges: [], hasNextPage: true });
  const [anchor, setAnchor] = createSignal<GalleryAnchor>();
  let mounted = false;
  let requestId = 0;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const images = createMemo(() => page().edges.map(edge => edge.node));

  const handleResult = (result: OperationResult<ImagesResult, ImagesArgs>) => {
    if (result.data) {
      const { before, after, last } = result.operation.variables;
      const { edges, pageInfo } = result.data.images;
      setPage(previous => mergeGalleryPage(previous, edges, last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage, last ? before : after));
    }

    setFetching(false);
    setError(result.error);
  };

  const newQuery = (currentTags: readonly string[], currentSort: ImageSort, cursor?: string, refresh = false) => {
    const id = ++requestId;
    clearTimeout(timeoutId);
    setFetching(true);
    setError(undefined);

    urqlClient
      .executeQuery(getRequest(currentTags, currentSort, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((result) => {
        if (id !== requestId) {
          return;
        }
        handleResult(result);
        if (id === requestId && !result.error && !result.stale && currentSort === "NEWEST") {
          scheduleRefresh(currentTags, currentSort);
        }
      })
      .catch((error: CombinedError) => {
        if (id === requestId) {
          setFetching(false);
          setError(error);
        }
      });
  };

  const scheduleRefresh = (currentTags: readonly string[], currentSort: ImageSort) => {
    timeoutId = setTimeout(newQuery, 20_000, currentTags, currentSort, undefined, true);
  };

  createEffect(() => [
    tags(),
    sort(),
  ] as const, ([currentTags, currentSort]) => {
    if (mounted) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    const saved = mounted
      ? undefined
      : readGallery<ImagesResult["images"]["edges"][number]>(currentTags, currentSort);
    mounted = true;
    setAnchor(saved?.anchor);
    setPage(saved?.page ?? { edges: [], hasNextPage: true });
    if (!saved) {
      newQuery(currentTags, currentSort);
    } else if (currentSort === "NEWEST" && !fetching()) {
      scheduleRefresh(currentTags, currentSort);
    }
    return () => {
      requestId++;
      clearTimeout(timeoutId);
    };
  });

  const fetchMore = () => {
    const { edges, hasNextPage } = page();
    const cursor = edges.at(-1)?.cursor;
    if (cursor && hasNextPage && !error() && !fetching()) {
      newQuery(tags(), sort(), cursor);
    }
  };

  const saveScroll = (anchor: GalleryAnchor | undefined) => saveGallery(anchor, tags(), sort(), page());

  return {
    images,
    fetching,
    error,
    fetchMore,
    anchor,
    saveScroll,
  };
};
