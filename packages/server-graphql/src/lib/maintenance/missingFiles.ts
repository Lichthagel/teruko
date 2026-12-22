import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { d_ImageToTag, db, dImage, dTag, dTagCategory } from "server-db";
import { imageStorage, isValidImageFilename } from "server-storage";
import { maintenanceTagCategory, missingFileTag } from "./missingFileTag.js";

export type MissingFileAction = "MARK_MISSING" | "CLEAR_RESTORED";

const findTag = async () => {
  const [tag] = await db.select().from(dTag).where(eq(dTag.slug, missingFileTag));
  if (tag && (tag.categorySlug !== maintenanceTagCategory || !tag.approved)) {
    throw new GraphQLError("An existing missing_file tag conflicts with maintenance. Rename it before continuing.");
  }
  return tag;
};

const imageFields = (tagId: number | undefined) => ({
  id: dImage.id,
  filename: dImage.filename,
  marked: sql<boolean>`EXISTS (
    SELECT 1 FROM ${d_ImageToTag}
    WHERE ${d_ImageToTag.imageId} = ${dImage.id} AND ${d_ImageToTag.tagId} = ${tagId ?? null}
  )`,
});

export const listMissingFileChanges = async (afterId: number, limit: number) => {
  const tag = await findTag();
  const entries = new Map<string, boolean>();
  for await (const entry of imageStorage.list()) {
    entries.set(entry.filename, entry.regular);
  }

  const changes: { id: number; filename: string; action: MissingFileAction }[] = [];
  let cursor = afterId;
  while (changes.length < limit) {
    const images = await db.select(imageFields(tag?.id)).from(dImage).where(gt(dImage.id, cursor)).orderBy(asc(dImage.id)).limit(5000);
    for (const { id, filename, marked } of images) {
      const regular = entries.get(filename);
      if (marked && regular === true) {
        changes.push({ id, filename, action: "CLEAR_RESTORED" });
      } else if (!marked && regular === undefined && isValidImageFilename(filename)) {
        changes.push({ id, filename, action: "MARK_MISSING" });
      }
      if (changes.length === limit) {
        return changes;
      }
    }
    if (images.length < 5000) {
      break;
    }
    cursor = images[images.length - 1]!.id;
  }
  return changes;
};

export const reconcileMissingFiles = async (ids: number[], action: MissingFileAction, dryRun: boolean) => {
  const tag = await findTag();
  const images = await db.select(imageFields(tag?.id)).from(dImage).where(inArray(dImage.id, ids));
  const marking = action === "MARK_MISSING";
  const changes: typeof images = [];
  for (const image of images) {
    if (image.marked === marking || !isValidImageFilename(image.filename)) {
      continue;
    }
    const state = await imageStorage.inspect(image.filename);
    if (state === (marking ? "missing" : "present")) {
      changes.push(image);
    }
  }

  let storageHasFiles = false;
  for await (const entry of imageStorage.list()) {
    if (entry.regular) {
      storageHasFiles = true;
      break;
    }
  }
  if (marking && !storageHasFiles) {
    throw new GraphQLError("Cannot mark images missing when image storage contains no regular files");
  }
  if (dryRun || !changes.length) {
    return changes.length;
  }

  return db.transaction(async (tx) => {
    if (marking && !tag) {
      await tx.insert(dTagCategory).values({ slug: maintenanceTagCategory }).onConflictDoNothing();
      await tx.insert(dTag).values({ slug: missingFileTag, categorySlug: maintenanceTagCategory, approved: true }).onConflictDoNothing();
    }
    const [currentTag] = await tx.select().from(dTag).where(eq(dTag.slug, missingFileTag)).for("update");
    if (!currentTag || currentTag.categorySlug !== maintenanceTagCategory || !currentTag.approved) {
      throw new GraphQLError("The maintenance tag changed during reconciliation");
    }
    const currentImages = await tx.select({ id: dImage.id, filename: dImage.filename }).from(dImage).where(inArray(dImage.id, changes.map(image => image.id))).orderBy(asc(dImage.id)).for("update");
    const candidates = new Map(changes.map(image => [image.id, image.filename]));
    const imageIds = [];
    for (const image of currentImages) {
      if (candidates.get(image.id) === image.filename
        && await imageStorage.inspect(image.filename) === (marking ? "missing" : "present")) {
        imageIds.push(image.id);
      }
    }
    if (!imageIds.length) {
      return 0;
    }
    const affected = marking
      ? await tx.insert(d_ImageToTag).values(imageIds.map(imageId => ({ imageId, tagId: currentTag.id }))).onConflictDoNothing().returning({ id: d_ImageToTag.imageId })
      : await tx.delete(d_ImageToTag).where(and(eq(d_ImageToTag.tagId, currentTag.id), inArray(d_ImageToTag.imageId, imageIds))).returning({ id: d_ImageToTag.imageId });
    return affected.length;
  });
};
