import { Readable } from "node:stream";
import sharp from "sharp";
import { defineDownloadRequestHandler } from "../downloadRequestHandler.js";

export const GET = defineDownloadRequestHandler(
  (filepath) => {
    const pipeline = sharp(filepath).avif({ quality: 90 });
    return Readable.toWeb(pipeline) as unknown as ReadableStream;
  },
  "avif",
);
