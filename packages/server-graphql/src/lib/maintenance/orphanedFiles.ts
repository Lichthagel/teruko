import { asc, eq, gt } from "drizzle-orm";
import { db, dImage } from "server-db";
import { imageStorage } from "server-storage";

const imageExtension = /\.(?:avif|gif|jpe?g|png|webp)$/i;
const scanBatchSize = 5000;

export const listOrphanedFiles = async () => {
  const filenames = new Set<string>();
  for await (const entry of imageStorage.list()) {
    if (entry.regular && imageExtension.test(entry.filename)) {
      filenames.add(entry.filename);
    }
  }

  let afterId = 0;
  while (filenames.size) {
    const images = await db.select({ id: dImage.id, filename: dImage.filename }).from(dImage).where(gt(dImage.id, afterId)).orderBy(asc(dImage.id)).limit(scanBatchSize);
    for (const image of images) {
      filenames.delete(image.filename);
      afterId = image.id;
    }
    if (images.length < scanBatchSize) {
      break;
    }
  }
  return [...filenames].sort();
};

export const quarantineOrphanedFiles = async (dryRun: boolean) => {
  const filenames = await listOrphanedFiles();
  if (dryRun) {
    return filenames.length;
  }

  let affected = 0;
  for (const filename of filenames) {
    const [image] = await db.select({ id: dImage.id }).from(dImage).where(eq(dImage.filename, filename));
    if (!image && await imageStorage.quarantine(filename)) {
      affected++;
    }
  }
  return affected;
};
