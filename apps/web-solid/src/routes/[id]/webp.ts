import { Readable } from "node:stream";
import sharp from "sharp";
import { defineDownloadRequestHandler } from "../../utils/downloadRequestHandler";

export const GET = defineDownloadRequestHandler(
  (filepath) => {
    const pipeline = sharp(filepath).webp({ quality: 100 });
    return Readable.toWeb(pipeline) as unknown as ReadableStream;
  },
  "webp",
);
