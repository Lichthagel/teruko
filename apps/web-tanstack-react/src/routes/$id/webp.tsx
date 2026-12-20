import { Readable } from "node:stream";
import { createFileRoute } from "@tanstack/react-router";
import sharp from "sharp";
import { defineDownloadRequestHandler } from "#/downloadRequestHandler";

export const Route = createFileRoute("/$id/webp")({
  server: {
    handlers: {
      GET: defineDownloadRequestHandler(
        (filepath) => {
          const pipeline = sharp(filepath).webp({ quality: 100 });

          return Readable.toWeb(pipeline) as unknown as ReadableStream;
        },
        "webp",
      ),
    },
  },
});
