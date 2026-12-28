import type { RequestHandler } from "@sveltejs/kit";
import { getThumbnail } from "server-storage/thumbnail";

export const GET = (({ params, request }) =>
  getThumbnail(params.filename, request)) satisfies RequestHandler<{ filename: string }>;
