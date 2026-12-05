import type { CombinedError, OperationResult } from "@urql/core";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { GalleryAnchor } from "client-virtual";
import type { ImageSort } from "models";
import type { Accessor } from "solid-js";
import { createRequest } from "@urql/core";
import { urqlClient } from "client-graphql";
import { Images } from "client-graphql/snippets";
import { readGallery, saveGallery } from "client-virtual";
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

  const [edges, setEdges] = createSignal<ImagesResult["images"]["edges"]>([]);
  const [hasNextPage, setHasNextPage] = createSignal(true);
  const [anchor, setAnchor] = createSignal<GalleryAnchor>();
  let mounted = false;
  let requestId = 0;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const images = createMemo(() => edges()?.map(edge => edge.node) ?? []);

  const handleResult = (result: OperationResult<ImagesResult, ImagesArgs>) => {
    if (result.data) {
      const usedCursor = result.operation.variables.last
        ? result.operation.variables.before
        : result.operation.variables.after;

      const { edges: newEdges, pageInfo } = result.data.images;

      setEdges((prevEdges) => {
        if (newEdges.length > 0) {
          if (usedCursor) {
            const idx = prevEdges.findIndex(
              edge => edge.cursor === usedCursor,
            );

            if (idx >= 0) {
              const previousKept = prevEdges.slice(0, idx + 1);
              const filteredNewEdges = newEdges.filter(edge => !previousKept.some(prev => prev.node.id === edge.node.id));

              return [
                ...previousKept,
                ...filteredNewEdges,
              ];
            } else {
              return newEdges;
            }
          } else {
            const idx = prevEdges.findIndex(
              image => image.cursor === newEdges.at(-1)?.cursor,
            );

            return idx === -1
              ? newEdges
              : [
                  ...newEdges,
                  ...prevEdges.slice(idx + 1),
                ];
          }
        }

        return usedCursor
          ? prevEdges
          : [];
      });

      setHasNextPage(result.operation.variables.last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage);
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
        if (!result.error && !result.stale && currentSort === "NEWEST") {
          timeoutId = setTimeout(newQuery, 20_000, currentTags, currentSort, undefined, true);
        }
      })
      .catch((error: CombinedError) => {
        if (id === requestId) {
          setFetching(false);
          setError(error);
        }
      });
  };

  createEffect(() => [
    tags(),
    sort(),
  ] as const, ([currentTags, currentSort]) => {
    const saved = mounted
      ? undefined
      : readGallery<ImagesResult["images"]["edges"][number]>(currentTags, currentSort);
    mounted = true;
    setAnchor(saved?.anchor);
    setEdges(saved?.page.edges ?? []);
    setHasNextPage(saved?.page.hasNextPage ?? true);
    if (!saved) {
      newQuery(currentTags, currentSort);
    }
    return () => {
      requestId++;
      clearTimeout(timeoutId);
    };
  });

  const fetchMore = () => {
    const cursor = edges().at(-1)?.cursor;
    if (cursor && hasNextPage() && !error() && !fetching()) {
      newQuery(tags(), sort(), cursor);
    }
  };

  const saveScroll = (anchor: GalleryAnchor | undefined) => saveGallery(anchor, tags(), sort(), {
    edges: edges(),
    hasNextPage: hasNextPage(),
  });

  return {
    images,
    fetching,
    error,
    fetchMore,
    anchor,
    saveScroll,
  };
};
