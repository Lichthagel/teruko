import type { RequestHandler } from "@qwik.dev/router";
import path from "node:path";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db, dImage } from "server-db";
import env from "server-env";
import sharp from "sharp";

const unsafeFilenameCharacters = /[^\x20-\x7E]|["\\]/gu;
const extendedFilenameCharacters = /['()*]/g;

export const download = (format?: "avif" | "webp"): RequestHandler => async ({ params, send }) => {
  const id = Number(params.id);
  const [image] = Number.isSafeInteger(id) && id > 0 && id <= 2147483647
    ? await db.select().from(dImage).where(eq(dImage.id, id)).limit(1)
    : [];
  if (!image) {
    send(404, "Not Found");
    return;
  }
  const filepath = path.resolve(env.IMG_FOLDER, image.filename);
  const file = Bun.file(filepath);
  if (!await file.exists()) {
    send(404, "Not Found");
    return;
  }
  const filename = format
    ? `${path.parse(image.filename).name}.${format}`
    : image.filename;
  const fallback = filename.replace(unsafeFilenameCharacters, "_");
  const encoded = encodeURIComponent(filename).replace(extendedFilenameCharacters, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  const body = format
    ? Readable.toWeb(sharp(filepath).toFormat(format, {
      quality: format === "avif"
        ? 90
        : 100,
    })) as unknown as ReadableStream
    : file;
  send(new Response(body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`,
    },
  }));
};
