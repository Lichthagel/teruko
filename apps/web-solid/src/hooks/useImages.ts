import type { CombinedError, OperationResult } from "@urql/core";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { ImageSort } from "models";
import type { Accessor } from "solid-js";
import { createRequest } from "@urql/core";
import { urqlClient } from "client-graphql";
import { galleryState } from "client-graphql/gallery";
import { Images } from "client-graphql/snippets";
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

  const state = galleryState(tags(), sort());
  const [edges, setEdges] = createSignal<ImagesResult["images"]["edges"]>(state.edges);
  const [hasNextPage, setHasNextPage] = createSignal(state.hasNextPage);
  let filtersChanged = state.edges.length === 0;
  let disposed = false;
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
          if (filtersChanged) {
            filtersChanged = false;
            return newEdges;
          }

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

        return prevEdges;
      });

      setHasNextPage(result.operation.variables.last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage);
    }

    state.edges = edges();
    state.hasNextPage = hasNextPage();
    setFetching(false);
    setError(result.error);

    if (!result.error && !result.stale && sort() === "NEWEST") {
      scheduleRefresh(tags(), sort());
    } else {
      cancelTimeout();
    }
  };

  const newQuery = (currentTags: readonly string[], currentSort: ImageSort, cursor?: string, refresh = false) => {
    const id = ++requestId;
    cancelTimeout();
    setFetching(true);
    setError(undefined);

    urqlClient
      .executeQuery(getRequest(currentTags, currentSort, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((result) => {
        if (disposed || id !== requestId) {
          return;
        }
        handleResult(result);
      })
      .catch((queryError: CombinedError) => {
        if (!disposed && id === requestId) {
          setFetching(false);
          setError(queryError);
        }
      });
  };

  const cancelTimeout = () => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
      timeoutId = undefined;
    }
  };

  const scheduleRefresh = (currentTags: readonly string[], currentSort: ImageSort) => {
    cancelTimeout();
    timeoutId = setTimeout(newQuery, 20_000, currentTags, currentSort, undefined, true);
  };

  createEffect(() => undefined, () => {
    if (state.edges.length === 0)
      newQuery(tags(), sort());
    else if (sort() === "NEWEST")
      scheduleRefresh(tags(), sort());
    return () => {
      disposed = true;
      requestId++;
      cancelTimeout();
    };
  });

  const fetchMore = () => {
    const cursor = edges().at(-1)?.cursor;
    if (cursor && hasNextPage() && !error() && !fetching()) {
      newQuery(tags(), sort(), cursor);
    }
  };

  return { images, fetching, error, fetchMore };
};
