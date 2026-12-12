import type { ImagesResult } from "client-graphql/snippets";
import type { GalleryAnchor, Page } from "client-virtual";
import type { ImageSort } from "models";
import type { CombinedError } from "urql";
import { Images } from "client-graphql/snippets";
import { mergeGalleryPage, readGallery, saveGallery, saveGalleryFilters } from "client-virtual";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRequest, useClient } from "urql";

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

type Edge = ImagesResult["images"]["edges"][number];

export const useImages = (
  tags: readonly string[],
  sort: ImageSort,
) => {
  const client = useClient();

  const [page, setPage] = useState<Page<Edge>>({ edges: [], hasNextPage: true });
  const [anchor, setAnchor] = useState<GalleryAnchor>();
  const initialQueryRef = useRef<typeof newQuery | undefined>(undefined);
  const activeRequestRef = useRef<symbol | undefined>(undefined);
  const filterKey = JSON.stringify([tags, sort]);
  const [fetchingRequest, setFetchingRequest] = useState<{ filterKey: string; request: symbol }>();
  const [queryError, setQueryError] = useState<{ filterKey: string; error: CombinedError }>();

  const fetching = fetchingRequest?.filterKey === filterKey && fetchingRequest.request === activeRequestRef.current;
  const error = queryError?.filterKey === filterKey
    ? queryError.error
    : undefined;

  const { edges, hasNextPage } = page;
  const images = useMemo(() => edges.map(edge => edge.node), [edges]);

  const newQuery = useCallback((cursor?: string, refresh = false) => {
    const request = Symbol("gallery request");
    activeRequestRef.current = request;
    setFetchingRequest({ filterKey, request });
    setQueryError(undefined);

    client
      .executeQuery(getRequest(tags, sort, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
        if (activeRequestRef.current !== request) {
          return;
        }
        if (res.data) {
          const { before, after, last } = res.operation.variables;
          const { edges, pageInfo } = res.data.images;
          setPage(previous => mergeGalleryPage(previous, edges, last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage, last ? before : after));
        }
        activeRequestRef.current = undefined;
        setFetchingRequest(current => current?.request === request
          ? undefined
          : current);
        setQueryError(res.error
          ? { filterKey, error: res.error }
          : undefined);
      })
      .catch((queryError: CombinedError) => {
        if (activeRequestRef.current === request) {
          activeRequestRef.current = undefined;
          setFetchingRequest(current => current?.request === request
            ? undefined
            : current);
          setQueryError({ filterKey, error: queryError });
        }
      });
  }, [client, filterKey, sort, tags]);

  useEffect(() => {
    initialQueryRef.current ??= newQuery;
    saveGalleryFilters(tags, sort);
    const saved = initialQueryRef.current === newQuery
      ? readGallery<Edge>(tags, sort)
      : undefined;
    setAnchor(saved?.anchor);
    setPage(saved?.page ?? { edges: [], hasNextPage: true });
    if (!saved) {
      newQuery();
    }

    return () => {
      activeRequestRef.current = undefined;
    };
  }, [newQuery, sort, tags]);

  const fetchMore = useCallback(() => {
    const cursor = edges.at(-1)?.cursor;
    if (cursor && hasNextPage && !error && !fetching && !activeRequestRef.current) {
      newQuery(cursor);
    }
  }, [
    edges,
    error,
    fetching,
    hasNextPage,
    newQuery,
  ]);

  const saveScroll = (anchor: GalleryAnchor | undefined) => saveGallery(anchor, tags, sort, page);
  return {
    fetching,
    error,
    images,
    fetchMore,
    anchor,
    saveScroll,
  };
};
