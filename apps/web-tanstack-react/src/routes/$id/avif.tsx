import { Readable } from "node:stream";
import { createFileRoute } from "@tanstack/react-router";
import sharp from "sharp";
import { defineDownloadRequestHandler } from "#/downloadRequestHandler";

export const Route = createFileRoute("/$id/avif")({
  server: {
    handlers: {
      GET: defineDownloadRequestHandler(
        (filepath) => {
          const pipeline = sharp(filepath).avif({ quality: 90 });

          return Readable.toWeb(pipeline) as unknown as ReadableStream;
        },
        "avif",
      ),
    },
  },
});
