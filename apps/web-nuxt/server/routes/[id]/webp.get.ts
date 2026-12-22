import { Readable } from "node:stream";
import sharp from "sharp";

import { defineDownloadEventHandler } from "~~/server/utils/downloadEventHandler";

export default defineDownloadEventHandler(
  (filepath) => {
    const pipeline = sharp(filepath).webp({ quality: 100 });

    return Readable.toWeb(pipeline) as unknown as ReadableStream;
  },
  "webp",
);
