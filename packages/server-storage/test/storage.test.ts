import { expect, spyOn, test } from "bun:test";
import { Buffer } from "node:buffer";
import { mkdir, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { createImageStorage, imageStorage } from "../src/index.js";
import { getThumbnail } from "../src/thumbnail.js";

const withStorage = async (run: (storage: ReturnType<typeof createImageStorage>, root: string) => Promise<void>) => {
  const root = await mkdtemp(path.join(tmpdir(), "teruko-storage-"));
  try {
    await run(createImageStorage(root), root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};

test("opens legacy filenames but not paths, symlinks, or directories", () => withStorage(async (storage, root) => {
  const filename = "My image (1).jpg";
  await Bun.write(path.join(root, filename), "legacy");
  await symlink(filename, path.join(root, "alias.jpg"));
  await mkdir(path.join(root, "directory.jpg"));
  expect(await (await storage.open(filename))?.file.text()).toBe("legacy");
  for (const invalid of [
    "../escape.jpg",
    "nested/file.jpg",
    "nested\\file.jpg",
    "alias.jpg",
    "directory.jpg",
    ".teruko-staging",
  ]) {
    expect(await storage.open(invalid)).toBeUndefined();
  }
  await expect(storage.remove("../escape.jpg")).rejects.toMatchObject({ code: "invalid-name" });
}));

test("hides incomplete writes and cleans up producer failures", () => withStorage(async (storage, root) => {
  await expect(storage.write("partial.avif", async (stagedPath) => {
    await Bun.write(stagedPath, "partial");
    expect(await storage.exists("partial.avif")).toBe(false);
    throw new Error("conversion failed");
  })).rejects.toThrow("conversion failed");
  expect(await storage.exists("partial.avif")).toBe(false);
  expect(await readdir(path.join(root, ".teruko-staging"))).toEqual([]);
}));

test("publishes concurrent writes without overwriting the winner", () => withStorage(async (storage, root) => {
  const write = (value: string) => storage.write("same.avif", async (stagedPath) => {
    await Bun.write(stagedPath, value);
    return value;
  });
  const result = await Promise.allSettled([
    write("first"),
    write("second"),
  ]);
  const winner = result.find(entry => entry.status === "fulfilled");
  const loser = result.find(entry => entry.status === "rejected");
  expect(winner?.value).toBeDefined();
  expect(loser?.reason).toMatchObject({ code: "already-exists" });
  expect(await (await storage.open("same.avif"))?.file.text()).toBe(winner?.value);
  expect(await readdir(path.join(root, ".teruko-staging"))).toEqual([]);
  await storage.remove("same.avif");
  await storage.remove("same.avif");
  expect(await storage.exists("same.avif")).toBe(false);
}));

test("serves thumbnails for originals taller than the WebP limit", () => withStorage(async (storage) => {
  const filename = "tall.avif";
  await storage.write(filename, stagedPath => sharp({
    create: {
      width: 64,
      height: 16_384,
      channels: 3,
      background: "white",
    },
  }).avif().toFile(stagedPath));

  const open = spyOn(imageStorage, "open").mockImplementation(storage.open);
  try {
    const response = await getThumbnail(filename, new Request(`http://localhost/thumb/${filename}`));
    expect(response.status).toBe(200);
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 64, height: 16_383 });
  } finally {
    open.mockRestore();
  }
}));

test("applies EXIF orientation before resizing thumbnails", () => withStorage(async (storage) => {
  const filename = "rotated.jpg";
  await storage.write(filename, stagedPath => sharp({
    create: {
      width: 600,
      height: 400,
      channels: 3,
      background: "white",
    },
  }).jpeg().withMetadata({ orientation: 6 }).toFile(stagedPath));

  const open = spyOn(imageStorage, "open").mockImplementation(storage.open);
  try {
    const response = await getThumbnail(filename, new Request(`http://localhost/thumb/${filename}`));
    expect(response.status).toBe(200);
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 400, height: 600 });
  } finally {
    open.mockRestore();
  }
}));
