import type { Client, RequestPolicy } from "@urql/core";
import type { ImageExt, ImageSort } from "models";
import { gql } from "@urql/core";

export type ImagesResult = {
  images: {
    edges: {
      cursor: string;
      node: ImageExt;
    }[];
    pageInfo: {
      startCursor: string;
      endCursor: string;
      hasPreviousPage: boolean;
      hasNextPage: boolean;
    };
  };
};

export type ImagesArgs = {
  tags: readonly string[];
  after?: string | null;
  before?: string | null;
  first?: number | null;
  last?: number | null;
  random?: boolean;
};

export const Images = gql<ImagesResult, ImagesArgs>`
query Images(
  $tags: [String!]
  $after: String
  $before: String
  $first: Int
  $last: Int
  $random: Boolean
) {
  images(
    tags: $tags
    after: $after
    before: $before
    first: $first
    last: $last
    random: $random
  ) {
    edges {
      cursor
      node {
        id
        title
        source
        filename
        createdAt
        updatedAt
        width
        height
        tags {
          slug
          approved
          category {
            color
          }
        }
      }
    }
    pageInfo {
      startCursor
      endCursor
      hasPreviousPage
      hasNextPage
    }
  }
}
`;

export const loadNextImages = (client: Client, requestPolicy?: RequestPolicy) => async (tags: readonly string[], sort: ImageSort, cursor?: string) => {
  const oldest = sort === "OLDEST";
  const random = sort === "RANDOM";
  const result = await client.query(Images, {
    tags,
    random,
    after: oldest ? null : cursor,
    before: oldest ? cursor : null,
    first: oldest ? null : 20,
    last: oldest ? 20 : null,
  }, {
    requestPolicy: requestPolicy ?? (random ? "network-only" : "cache-first"),
  }).toPromise();
  if (result.error || !result.data) {
    throw result.error ?? new Error("Unable to load the next image.");
  }
  const { edges, pageInfo } = result.data.images;
  return {
    edges,
    hasNextPage: oldest ? pageInfo.hasPreviousPage : pageInfo.hasNextPage,
  };
};
