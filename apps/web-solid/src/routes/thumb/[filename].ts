import type { APIHandler } from "filesystem-routing/api";
import { getThumbnail } from "server-storage/thumbnail";

export const GET: APIHandler = ({ params, request }) => {
  if (!params?.filename) {
    return new Response(null, { status: 404 });
  }
  try {
    return getThumbnail(decodeURIComponent(params.filename), request);
  } catch (error) {
    if (!(error instanceof URIError)) {
      throw error;
    }
    return new Response(null, { status: 404 });
  }
};
