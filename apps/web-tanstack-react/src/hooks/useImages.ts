import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { ImageSort } from "models";
import type { CombinedError, OperationResult } from "urql";
import { galleryState, mergeGalleryPage } from "client-graphql/gallery";
import { Images } from "client-graphql/snippets";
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

  const stateRef = useRef(galleryState(tags, sort));
  const [edges, setEdges] = useState<Edge[]>(stateRef.current.edges);
  const [hasNextPage, setHasNextPage] = useState(stateRef.current.hasNextPage);
  const inFlightRef = useRef(false);
  const disposedRef = useRef(false);

  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<CombinedError>();

  const images = useMemo(() => edges.map(edge => edge.node), [edges]);

  const handleChange = useCallback((res: OperationResult<ImagesResult, ImagesArgs>): void => {
    if (res.data) {
      const { before, after, last } = res.operation.variables;
      const next = mergeGalleryPage(stateRef.current, res.data.images, last ? before : after, !!last);
      stateRef.current.edges = next.edges;
      stateRef.current.hasNextPage = next.hasNextPage;
      setEdges(next.edges);
      setHasNextPage(next.hasNextPage);
    }

    setFetching(false);
    setError(res.error);
  }, []);

  const newQuery = useCallback((cursor?: string, refresh = false) => {
    if (inFlightRef.current)
      return;
    inFlightRef.current = true;
    setFetching(true);

    const requested = stateRef.current;
    client
      .executeQuery(getRequest(tags, sort, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
        if (!disposedRef.current && stateRef.current === requested)
          handleChange(res);
      })
      .catch((error) => {
        console.error(error);
      })
      .finally(() => {
        inFlightRef.current = false;
      });
  }, [client, handleChange, sort, tags]);

  useEffect(() => {
    disposedRef.current = false;
    stateRef.current = galleryState(tags, sort);
    setEdges(stateRef.current.edges);
    setHasNextPage(stateRef.current.hasNextPage);
    if (stateRef.current.edges.length === 0)
      newQuery();
    return () => {
      disposedRef.current = true;
    };
  }, [newQuery, tags, sort]);

  const fetchMore = useCallback(() => {
    if (!fetching && hasNextPage && !error) {
      newQuery(edges.at(-1)?.cursor, false);
    }
  }, [
    edges,
    error,
    fetching,
    hasNextPage,
    newQuery,
  ]);

  return { fetching, error, images, fetchMore };
};
