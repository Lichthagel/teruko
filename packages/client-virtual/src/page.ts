export type Page<T> = { edges: T[]; hasNextPage: boolean };

type GalleryEdge = { cursor: string; node: { id: string | number } };

export const mergeGalleryPage = <T extends GalleryEdge>(
  previous: Page<T>,
  edges: T[],
  hasNextPage: boolean,
  cursor: string | null | undefined,
): Page<T> => {
  if (cursor) {
    const seen = new Set(previous.edges.map(edge => edge.node.id));
    const added = edges.filter((edge) => {
      if (seen.has(edge.node.id)) {
        return false;
      }
      seen.add(edge.node.id);
      return true;
    });

    if (!added.length) {
      return { edges: previous.edges, hasNextPage: false };
    }

    // The next request uses the last rendered edge's cursor.
    return {
      edges: [
        ...previous.edges,
        ...added,
      ],
      hasNextPage: hasNextPage && added.at(-1)?.cursor !== cursor,
    };
  }

  const last = edges.at(-1);
  const overlap = last
    ? previous.edges.findIndex(edge => edge.cursor === last.cursor)
    : -1;
  const tail = overlap >= 0
    ? previous.edges.slice(overlap + 1)
    : [];

  return tail.length
    ? {
        edges: [
          ...edges,
          ...tail,
        ],
        hasNextPage: previous.hasNextPage,
      }
    : { edges, hasNextPage };
};

export const isNearGalleryEnd = (lastIndex: number | undefined, imageCount: number, columns: number) =>
  lastIndex !== undefined && lastIndex < imageCount && lastIndex >= imageCount - columns * 3;
