import { createAPIHandler } from "filesystem-routing/api";
import { protectAppRequest } from "server-auth/routes";
import routes from "virtual:file-routes";

const protectRequest = async (
  request: Request,
  next: (request?: Request) => Response | Promise<Response>,
) => {
  if (new URL(request.url).pathname === "/graphql")
    return next(request);

  const response = await protectAppRequest(request);
  return response ?? next(request);
};

export default [
  protectRequest,
  createAPIHandler(routes),
];
