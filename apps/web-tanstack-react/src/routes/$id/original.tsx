import { createFileRoute } from "@tanstack/react-router";
import { defineDownloadRequestHandler } from "#/downloadRequestHandler";

export const Route = createFileRoute("/$id/original")({
  server: {
    handlers: {
      GET: defineDownloadRequestHandler(),
    },
  },
});
