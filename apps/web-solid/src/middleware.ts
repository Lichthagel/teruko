import type { StartMiddleware } from "@solidjs/vite-plugin";
import { createAPIHandler } from "filesystem-routing/api";
import { protectAppRequest } from "server-auth/routes";
import routes from "virtual:file-routes";

const protectRequest: StartMiddleware = async (event, next) => {
  const { request } = event;
  if (new URL(request.url).pathname === "/graphql")
    return next();

  const response = await protectAppRequest(request);
  return response ?? next();
};

export default [
  protectRequest,
  createAPIHandler(routes),
];
