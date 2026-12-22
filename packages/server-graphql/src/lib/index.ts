import type { ImageExt, ImageMeta } from "models";
import type { Metadata } from "sharp";
import path from "node:path";
import { sql } from "drizzle-orm";
import { fileTypeFromFile } from "file-type";
import { GraphQLError } from "graphql";
import {
  d_ImageToTag,
  db,
  dImage,
  dTag,
} from "server-db";
import { imageStorage, ImageStorageError, isValidImageFilename } from "server-storage";
import sharp from "sharp";
import { missingFileTag } from "./maintenance/missingFileTag.js";

const mimeTypeRegex = /^image\/(?:jpeg|gif|png|webp|avif)$/;

const inUpload: Set<string> = new Set();

const hasDimensions = (
  metadata: Metadata,
): metadata is Metadata & { width: number; height: number } =>
  metadata.width !== undefined && metadata.height !== undefined;

const toFilename = (basename: string) => `${basename}.avif`;

const saveImage = async (body: ReadableStream<Uint8Array>, filename: string) => {
  if (
    await db.query.Image.findFirst({
      where: (images, { eq }) => eq(images.filename, filename),
    })
  ) { throw new GraphQLError("image with that filename already exists"); }

  try {
    return await imageStorage.write(filename, async (stagedPath) => {
      // Sharp buffers streamed inputs internally; spool to disk and give it a path.
      const input = path.join(path.dirname(stagedPath), "source");
      await Bun.write(input, body);
      const fileType = await fileTypeFromFile(input);
      if (!fileType || !mimeTypeRegex.test(fileType.mime)) {
        throw new GraphQLError("not an image");
      }
      await sharp(input).avif({ quality: 90 }).toFile(stagedPath);
      const metadata = await sharp(stagedPath).metadata();
      if (!hasDimensions(metadata)) {
        throw new GraphQLError("cant read image dimensions");
      }
      return metadata;
    });
  } catch (error) {
    if (error instanceof ImageStorageError && error.code === "already-exists") {
      throw new GraphQLError("image with that filename already exists");
    }
    throw error;
  }
};

const insertIntoDB = async (imageMeta: ImageMeta, fileMeta: Metadata & { width: number; height: number }, filename: string) => {
  const image = await db.transaction(async (tx) => {
    const imageResults = await tx
      .insert(dImage)
      .values(
        {
          filename,
          width: fileMeta.width,
          height: fileMeta.height,
          title: imageMeta.title,
          source: imageMeta.source,
        },
      )
      .returning();

    const imageResult = imageResults[0];

    if (!imageResult) {
      throw new Error("Image not created");
    }

    const image: ImageExt = {
      ...imageResult,
      tags: [],
    };

    if (imageMeta.tags && imageMeta.tags.length > 0) {
      await tx
        .insert(dTag)
        .values(imageMeta.tags)
        .onConflictDoNothing();

      await tx.insert(d_ImageToTag).values(
        imageMeta.tags.map(tag => ({
          imageId: image.id,
          tagId: sql`(SELECT id FROM "Tag" WHERE "slug" = ${tag.slug})`,
        })),
      );
    }

    return image;
  });

  return image;
};

const processImage = async (body: ReadableStream<Uint8Array>, basename: string, meta: ImageMeta) => {
  const filename = toFilename(basename);
  try {
    if (meta.tags?.some(tag => tag.slug === missingFileTag)) {
      throw new GraphQLError("missing_file is reserved for maintenance");
    }
    if (!isValidImageFilename(filename)) {
      throw new GraphQLError("invalid image filename");
    }
    if (inUpload.has(filename)) {
      throw new GraphQLError("image is already being uploaded");
    }

    inUpload.add(filename);
    try {
      const metadata = await saveImage(body, filename);
      try {
        return await insertIntoDB(meta, metadata, filename);
      } catch (error) {
        await imageStorage.remove(filename).catch(cleanupError => console.error("Could not remove unpublished image row's file", cleanupError));
        throw error;
      }
    } finally {
      inUpload.delete(filename);
    }
  } finally {
    await body.cancel().catch(() => undefined);
  }
};

export const processBlob = (blob: Blob, basename: string, meta: ImageMeta) =>
  processImage(blob.stream(), basename, meta);

const fileExtensionRegex = /\.[^.]+$/;

export const processFile = async (file: File, meta: ImageMeta) => {
  const basename = file.name.replace(fileExtensionRegex, "");

  return processBlob(file, basename, meta);
};

export const processUrl = async (url: string, meta: ImageMeta) => {
  const basename = url.split("/").pop();
  if (!basename) {
    throw new GraphQLError("failed to parse basename");
  }

  const res = await fetch(url);
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => undefined);
    throw new GraphQLError("failed to fetch image");
  }
  return processImage(res.body, basename, meta);
};
