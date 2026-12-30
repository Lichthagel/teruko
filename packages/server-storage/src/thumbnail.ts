import type { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { LRUCache } from "lru-cache";
import pLimit from "p-limit";
import sharp from "sharp";
import { imageStorage } from "./index.js";

type Thumbnail = { bytes: Buffer<ArrayBuffer>; etag: string };

const limit = pLimit(2);
const thumbnails = new LRUCache<string, Thumbnail>({
  maxSize: 128 * 1024 * 1024,
  ttl: 60 * 60 * 1000,
  sizeCalculation: thumbnail => thumbnail.bytes.byteLength,
  fetchMethod: filename => limit(async () => {
    const source = await imageStorage.open(filename);
    if (!source) {
      return;
    }

    const bytes = await sharp(source.path)
      .autoOrient()
      .resize({
        width: 480,
        height: 16_383,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer()
      .catch(async (error: unknown) => {
        if (await imageStorage.exists(filename)) {
          throw error;
        }
      });

    if (bytes) {
      return { bytes, etag: `"${createHash("sha256").update(bytes).digest("base64url")}"` };
    }
  }),
});

export const getThumbnail = async (filename: string, request: Request): Promise<Response> => {
  const thumbnail = await thumbnails.fetch(filename);
  if (!thumbnail) {
    return new Response(null, { status: 404 });
  }

  const headers = new Headers({
    "Cache-Control": "private, no-cache",
    "ETag": thumbnail.etag,
  });
  const validators = request.headers.get("if-none-match")?.split(",");
  if (validators?.some((validator) => {
    const value = validator.trim();
    return value === "*" || value.replace(/^W\//, "") === thumbnail.etag;
  })) {
    return new Response(null, { status: 304, headers });
  }

  headers.set("Content-Type", "image/webp");
  return new Response(thumbnail.bytes, { headers });
};
