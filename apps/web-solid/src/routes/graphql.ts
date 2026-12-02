import type { APIHandler } from "filesystem-routing/api";
import { getYoga } from "server-graphql";

const yoga = getYoga({ Response });
const graphql: APIHandler = ({ request }) => yoga.fetch(request);

export { graphql as GET, graphql as OPTIONS, graphql as POST };
