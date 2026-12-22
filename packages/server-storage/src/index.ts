import type { BunFile } from "bun";
import { link, lstat, mkdir, mkdtemp, opendir, rm, unlink } from "node:fs/promises";
import path from "node:path";
import env from "server-env";

const stagingName = ".teruko-staging";
const quarantineName = ".teruko-quarantine";
const invalidCharacters = /[/\\\p{Cc}]/u;

const errorCode = (error: unknown) =>
  (error as NodeJS.ErrnoException | undefined)?.code;

export class ImageStorageError extends Error {
  constructor(public readonly code: "invalid-name" | "already-exists", filename: string, cause?: unknown) {
    super(`Image storage: ${code}: ${filename}`, { cause });
    this.name = "ImageStorageError";
  }
}

export const isValidImageFilename = (filename: string) =>
  filename.length > 0 && filename !== "." && filename !== ".."
  && filename !== stagingName && filename !== quarantineName && !invalidCharacters.test(filename);

export const createImageStorage = (root: string) => {
  const directory = path.resolve(root);
  const staging = path.join(directory, stagingName);
  const quarantine = path.join(directory, quarantineName);
  const resolveFilename = (filename: string) => {
    if (!isValidImageFilename(filename)) {
      throw new ImageStorageError("invalid-name", filename);
    }
    return path.join(directory, filename);
  };

  const open = async (filename: string): Promise<{ file: BunFile; path: string } | undefined> => {
    if (!isValidImageFilename(filename)) {
      return undefined;
    }
    const filepath = resolveFilename(filename);
    try {
      if (!(await lstat(filepath)).isFile()) {
        return undefined;
      }
    } catch (error) {
      if (errorCode(error) === "ENOENT") {
        return undefined;
      }
      throw error;
    }
    return {
      file: Bun.file(filepath),
      path: filepath,
    };
  };

  return {
    open,
    exists: async (filename: string) => (await open(filename)) !== undefined,
    async* list() {
      for await (const entry of await opendir(directory)) {
        if (isValidImageFilename(entry.name)) {
          yield {
            filename: entry.name,
            regular: entry.isFile(),
          };
        }
      }
    },
    inspect: async (filename: string) => {
      try {
        return (await lstat(resolveFilename(filename))).isFile()
          ? "present"
          : "nonregular";
      } catch (error) {
        if (errorCode(error) === "ENOENT") {
          return "missing";
        }
        throw error;
      }
    },
    quarantine: async (filename: string) => {
      const source = await open(filename);
      if (!source) {
        return false;
      }
      await mkdir(quarantine, { recursive: true, mode: 0o700 });
      if (!(await lstat(quarantine)).isDirectory()) {
        throw new Error("Image quarantine must be a directory");
      }
      // Link before unlinking so a collision or interrupted move cannot lose the file.
      try {
        await link(source.path, path.join(quarantine, filename));
      } catch (error) {
        if (errorCode(error) === "EEXIST" || errorCode(error) === "ENOENT") {
          return false;
        }
        throw error;
      }
      await unlink(source.path);
      return true;
    },
    remove: async (filename: string) => {
      try {
        await unlink(resolveFilename(filename));
      } catch (error) {
        if (errorCode(error) !== "ENOENT") {
          throw error;
        }
      }
    },
    write: async <T>(filename: string, produce: (stagedPath: string) => Promise<T>): Promise<T> => {
      const target = resolveFilename(filename);
      await mkdir(staging, { recursive: true, mode: 0o700 });
      const operation = await mkdtemp(path.join(staging, "write-"));
      const stagedPath = path.join(operation, filename);
      try {
        const result = await produce(stagedPath);
        const output = await lstat(stagedPath);
        if (!output.isFile() || output.size === 0) {
          throw new Error("Image producer did not write a nonempty regular file");
        }
        try {
          await link(stagedPath, target);
        } catch (error) {
          if (errorCode(error) === "EEXIST") {
            throw new ImageStorageError("already-exists", filename, error);
          }
          throw error;
        }
        return result;
      } finally {
        await rm(operation, { recursive: true, force: true }).catch(error => console.error("Could not clean image staging directory", error));
      }
    },
  };
};

export const imageStorage = createImageStorage(env.IMG_FOLDER);
