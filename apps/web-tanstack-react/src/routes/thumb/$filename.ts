import { createFileRoute } from "@tanstack/react-router";
import { getThumbnail } from "server-storage/thumbnail";

export const Route = createFileRoute("/thumb/$filename")({
  server: {
    handlers: {
      GET: ({ params, request }) => getThumbnail(params.filename, request),
    },
  },
});
