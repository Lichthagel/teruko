import type { APIHandler } from "filesystem-routing/api";
import { getYoga, protectGraphqlRequest } from "server-graphql";

const yoga = getYoga({ Response });
const graphql: APIHandler = async ({ request }) => {
  if (request.method !== "OPTIONS") {
    const protectedResponse = await protectGraphqlRequest(request);
    if (protectedResponse)
      return protectedResponse;
  }
  return yoga.fetch(request);
};

export { graphql as GET, graphql as OPTIONS, graphql as POST };
