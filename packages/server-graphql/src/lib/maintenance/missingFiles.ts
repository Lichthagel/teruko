import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { d_ImageToTag, db, dImage, dTag, dTagCategory } from "server-db";
import { imageStorage, isValidImageFilename } from "server-storage";
import { maintenanceTagCategory, missingFileTag } from "./missingFileTag.js";

export type MissingFileAction = "MARK_MISSING" | "CLEAR_RESTORED";
type MissingFileChange = { id: number; filename: string; action: MissingFileAction };

const writeBatchSize = 100;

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

const scanMissingFileChanges = async (afterId: number, limit: number, tagId?: number, requireFiles = false) => {
  const entries = new Map<string, boolean>();
  let storageHasFiles = false;
  for await (const entry of imageStorage.list()) {
    entries.set(entry.filename, entry.regular);
    storageHasFiles ||= entry.regular;
  }
  if (requireFiles && !storageHasFiles) {
    throw new GraphQLError("Cannot mark images missing when image storage contains no regular files");
  }

  const changes: MissingFileChange[] = [];
  let cursor = afterId;
  while (changes.length < limit) {
    const images = await db.select(imageFields(tagId)).from(dImage).where(gt(dImage.id, cursor)).orderBy(asc(dImage.id)).limit(5000);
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

export const listMissingFileChanges = async (afterId: number, limit: number) => {
  const tag = await findTag();
  return scanMissingFileChanges(afterId, limit, tag?.id);
};

const applyBatch = (changes: MissingFileChange[], createTag: boolean) =>
  db.transaction(async (tx) => {
    if (createTag) {
      await tx.insert(dTagCategory).values({ slug: maintenanceTagCategory }).onConflictDoNothing();
      await tx.insert(dTag).values({ slug: missingFileTag, categorySlug: maintenanceTagCategory, approved: true }).onConflictDoNothing();
    }
    const [currentTag] = await tx.select().from(dTag).where(eq(dTag.slug, missingFileTag)).for("update");
    if (!currentTag || currentTag.categorySlug !== maintenanceTagCategory || !currentTag.approved) {
      throw new GraphQLError("The maintenance tag changed during reconciliation");
    }
    const currentImages = await tx.select({ id: dImage.id, filename: dImage.filename }).from(dImage).where(inArray(dImage.id, changes.map(image => image.id))).orderBy(asc(dImage.id)).for("update");
    const candidates = new Map(changes.map(image => [image.id, image]));
    const missingIds: number[] = [];
    const restoredIds: number[] = [];
    for (const image of currentImages) {
      const candidate = candidates.get(image.id);
      if (candidate?.filename !== image.filename) {
        continue;
      }
      const state = await imageStorage.inspect(image.filename);
      if (candidate.action === "MARK_MISSING" && state === "missing") {
        missingIds.push(image.id);
      } else if (candidate.action === "CLEAR_RESTORED" && state === "present") {
        restoredIds.push(image.id);
      }
    }
    let affected = 0;
    if (missingIds.length) {
      const marked = await tx.insert(d_ImageToTag).values(missingIds.map(imageId => ({ imageId, tagId: currentTag.id }))).onConflictDoNothing().returning({ id: d_ImageToTag.imageId });
      affected += marked.length;
    }
    if (restoredIds.length) {
      const cleared = await tx.delete(d_ImageToTag).where(and(eq(d_ImageToTag.tagId, currentTag.id), inArray(d_ImageToTag.imageId, restoredIds))).returning({ id: d_ImageToTag.imageId });
      affected += cleared.length;
    }
    return affected;
  });

export const reconcileMissingFiles = async (dryRun: boolean) => {
  const tag = await findTag();
  const changes = await scanMissingFileChanges(0, Infinity, tag?.id, true);
  let affected = 0;
  if (dryRun) {
    for (const image of changes) {
      const state = await imageStorage.inspect(image.filename);
      if (state === (image.action === "MARK_MISSING"
        ? "missing"
        : "present")) {
        affected++;
      }
    }
    return affected;
  }

  for (let offset = 0; offset < changes.length; offset += writeBatchSize) {
    affected += await applyBatch(changes.slice(offset, offset + writeBatchSize), !tag && offset === 0);
  }
  return affected;
};
