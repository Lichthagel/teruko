import type { YogaServerInstance, YogaServerOptions } from "graphql-yoga";
import { useGraphQlJit } from "@envelop/graphql-jit";
import { useAPQ } from "@graphql-yoga/plugin-apq";
import {
  createYoga,

} from "graphql-yoga";

import schema from "./schema/index.js";

export const MAX_REQUEST_BODY_SIZE = 500 * 1024 * 1024;

export const getYoga = (
  fetchAPI: YogaServerOptions<object, object>["fetchAPI"],
): YogaServerInstance<object, object> =>
  createYoga({
    schema,
    graphqlEndpoint: "/graphql",
    fetchAPI,
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    plugins: [
      useGraphQlJit(),
      useAPQ(),
    ],
    cors: {
      origin: "*",
    },
  });

export { default as schema } from "./schema/index.js";

export type { YogaServerInstance } from "graphql-yoga";
