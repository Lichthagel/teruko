import { and, asc, eq, gt, inArray, ne, notExists } from "drizzle-orm";
import { d_ImageToTag, db, dTag } from "server-db";
import { missingFileTag } from "./missingFileTag.js";

const hasNoImageReferences = notExists(
  db.select({ tagId: d_ImageToTag.tagId })
    .from(d_ImageToTag)
    .where(eq(d_ImageToTag.tagId, dTag.id)),
);

export const listUnusedTags = async (
  afterId: number | undefined,
  limit: number,
): Promise<(typeof dTag.$inferSelect)[]> => {
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError("limit must be a non-negative safe integer");
  }

  const after = afterId === undefined
    ? undefined
    : gt(dTag.id, afterId);
  return db.select()
    .from(dTag)
    .where(and(hasNoImageReferences, after))
    .orderBy(asc(dTag.id))
    .limit(limit);
};

export const pruneUnusedTags = async ({ dryRun, includeApproved, limit }: {
  dryRun: boolean;
  includeApproved: boolean;
  limit: number;
}): Promise<number> => {
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError("limit must be a non-negative safe integer");
  }

  const approval = includeApproved
    ? undefined
    : eq(dTag.approved, false);
  const eligible = and(hasNoImageReferences, approval, ne(dTag.slug, missingFileTag));

  if (dryRun) {
    const candidates = await db.select({ id: dTag.id })
      .from(dTag)
      .where(eligible)
      .orderBy(asc(dTag.id))
      .limit(limit);
    return candidates.length;
  }

  return db.transaction(async (tx) => {
    const candidates = await tx.select({ id: dTag.id })
      .from(dTag)
      .where(eligible)
      .orderBy(asc(dTag.id))
      .limit(limit)
      .for("update");

    if (candidates.length === 0) {
      return 0;
    }

    // FOR UPDATE conflicts with the FK check's key-share lock. Use a fresh
    // snapshot to see any references committed while acquiring those locks.
    const deleted = await tx.delete(dTag)
      .where(and(inArray(dTag.id, candidates.map(({ id }) => id)), eligible))
      .returning({ id: dTag.id });
    return deleted.length;
  }, { isolationLevel: "read committed" });
};
