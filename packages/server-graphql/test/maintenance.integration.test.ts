import { SQL } from "bun";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("GraphQL maintenance", () => {
  const database = `maintenance_test_${crypto.randomUUID().replaceAll("-", "")}`;
  const previousUrl = process.env.DATABASE_URL;
  const previousImageFolder = process.env.IMG_FOLDER;
  let admin: SQL | undefined;
  let createdDatabase = false;
  let imageFolder: string | undefined;
  let serverDb: typeof import("server-db");
  let yoga: ReturnType<typeof import("server-graphql")["getYoga"]>;

  beforeAll(async () => {
    admin = new SQL(databaseUrl!);
    await admin`CREATE DATABASE ${admin(database)}`;
    createdDatabase = true;
    imageFolder = await mkdtemp(path.join(tmpdir(), "teruko-maintenance-"));
    const url = new URL(databaseUrl!);
    url.pathname = `/${database}`;
    process.env.DATABASE_URL = url.href;
    process.env.IMG_FOLDER = imageFolder;

    serverDb = await import("server-db");
    const { getYoga } = await import("server-graphql");
    await serverDb.ensureDatabaseReady();
    yoga = getYoga();
  });

  afterAll(async () => {
    if (previousUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousUrl;
    }
    if (previousImageFolder === undefined) {
      delete process.env.IMG_FOLDER;
    } else {
      process.env.IMG_FOLDER = previousImageFolder;
    }
    try {
      if (admin && createdDatabase) {
        await admin`DROP DATABASE ${admin(database)} WITH (FORCE)`;
      }
    } finally {
      await Promise.all([
        admin?.close(),
        imageFolder && rm(imageFolder, { recursive: true, force: true }),
      ]);
    }
  });

  beforeEach(async () => {
    await rm(imageFolder!, { recursive: true, force: true });
    await mkdir(imageFolder!);
    const { db, d_ImageToTag, dImage, dTag, dTagCategory } = serverDb;
    await db.delete(d_ImageToTag);
    await db.delete(dImage);
    await db.delete(dTag);
    await db.delete(dTagCategory);
  });

  const request = async (query: string, variables?: Record<string, unknown>) => {
    const response = await yoga.fetch("http://localhost/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    expect(response.ok).toBe(true);
    const result = await response.json();
    expect(result.errors).toBeUndefined();
    return result.data;
  };

  test("previews and deletes unused tags through GraphQL", async () => {
    const { db, d_ImageToTag, dImage, dTag, dTagCategory } = serverDb;
    await db.insert(dTagCategory).values({ slug: "general" });
    const tags = await db.insert(dTag).values([
      { slug: "unused" },
      { slug: "categorized", categorySlug: "general" },
      { slug: "approved", approved: true },
      { slug: "referenced" },
    ]).returning();
    const [image] = await db.insert(dImage).values({
      filename: "test.jpg",
      width: 1,
      height: 1,
    }).returning();
    await db.insert(d_ImageToTag).values({ imageId: image!.id, tagId: tags[3]!.id });

    const list = async (after?: string) => (await request(`
      query UnusedTags($after: String) {
        maintenance {
          unusedTags(first: 1, after: $after) {
            edges { node { slug } }
            pageInfo { endCursor hasNextPage }
          }
        }
      }
    `, { after })).maintenance.unusedTags;
    const prune = async (deleteUnusedTags: { dryRun?: boolean; includeApproved?: boolean }) => (await request(`
      mutation Prune($input: MaintenanceInput!) {
        maintenance(input: $input) { dryRun affected }
      }
    `, {
      input: { deleteUnusedTags },
    })).maintenance;

    const first = await list();
    expect(first.edges).toEqual([
      {
        node: { slug: "unused" },
      },
    ]);
    expect(first.pageInfo.hasNextPage).toBe(true);
    expect((await list(first.pageInfo.endCursor)).edges).toEqual([
      {
        node: { slug: "categorized" },
      },
    ]);

    expect(await prune({})).toEqual({ dryRun: true, affected: 2 });
    expect(await db.select().from(dTag)).toHaveLength(4);
    expect(await prune({ dryRun: false })).toEqual({ dryRun: false, affected: 2 });
    expect((await list()).edges).toEqual([
      {
        node: { slug: "approved" },
      },
    ]);
    expect(await prune({ dryRun: false, includeApproved: true })).toEqual({ dryRun: false, affected: 1 });
    expect(await prune({ dryRun: false })).toEqual({ dryRun: false, affected: 0 });
    expect((await db.select().from(dTag)).map(tag => tag.slug)).toEqual(["referenced"]);
    expect(await db.select().from(d_ImageToTag)).toHaveLength(1);
  });
  test("previews, marks, and clears missing files through GraphQL", async () => {
    const { db, d_ImageToTag, dImage, dTag } = serverDb;
    const [present, missing] = await db.insert(dImage).values([
      { filename: "present.jpg", width: 1, height: 1 },
      { filename: "missing.jpg", width: 1, height: 1 },
      { filename: "symlink.jpg", width: 1, height: 1 },
    ]).returning();
    await Bun.write(path.join(imageFolder!, present!.filename), "fixture");
    await symlink(present!.filename, path.join(imageFolder!, "symlink.jpg"));

    const preview = async () => {
      const data = await request(`{
        maintenance {
          missingFileChanges { edges { node { imageId filename action } } }
        }
      }`);
      return data.maintenance.missingFileChanges.edges.map(({ node }: { node: unknown }) => node);
    };
    const reconcile = async (dryRun?: boolean) => {
      const data = await request(`mutation Reconcile($input: MaintenanceInput!) {
        maintenance(input: $input) { dryRun affected }
      }`, {
        input: {
          reconcileMissingFiles: {
            dryRun,
          },
        },
      });
      return data.maintenance;
    };

    const candidate = {
      imageId: String(missing!.id),
      filename: missing!.filename,
    };
    expect(await preview()).toEqual([
      { ...candidate, action: "MARK_MISSING" },
    ]);
    expect(await reconcile()).toEqual({ dryRun: true, affected: 1 });
    expect(await db.select().from(dTag)).toHaveLength(0);

    const missingPath = path.join(imageFolder!, missing!.filename);
    await Bun.write(missingPath, "restored after preview");
    expect(await reconcile(false)).toEqual({ dryRun: false, affected: 0 });
    await rm(missingPath);
    expect(await reconcile(false)).toEqual({ dryRun: false, affected: 1 });
    expect(await reconcile(false)).toEqual({ dryRun: false, affected: 0 });
    const [tag] = await db.select().from(dTag);
    expect(tag?.slug).toBe("missing_file");
    expect(await db.select().from(d_ImageToTag)).toEqual([
      { imageId: missing!.id, tagId: tag!.id },
    ]);

    await Bun.write(missingPath, "restored");
    expect(await preview()).toEqual([
      { ...candidate, action: "CLEAR_RESTORED" },
    ]);
    const [newlyMissing] = await db.insert(dImage).values({ filename: "newly-missing.jpg", width: 1, height: 1 }).returning();
    expect(await reconcile(false)).toEqual({ dryRun: false, affected: 2 });
    expect(await db.select().from(d_ImageToTag)).toEqual([
      { imageId: newlyMissing!.id, tagId: tag!.id },
    ]);
    expect(await preview()).toEqual([]);

    await db.insert(dImage).values(Array.from({ length: 101 }, (_, index) => ({
      filename: `batch-${index}.jpg`,
      width: 1,
      height: 1,
    })));
    expect(await reconcile()).toEqual({ dryRun: true, affected: 101 });
    expect(await reconcile(false)).toEqual({ dryRun: false, affected: 101 });
    expect(await preview()).toEqual([]);
  });
  test("previews and quarantines unreferenced image files through GraphQL", async () => {
    const { db, dImage } = serverDb;
    const root = imageFolder!;
    const quarantine = path.join(root, ".teruko-quarantine");
    await mkdir(quarantine);
    await db.insert(dImage).values({ filename: "referenced.jpg", width: 1, height: 1 });
    await Bun.write(path.join(root, "referenced.jpg"), "referenced");
    await Bun.write(path.join(root, "orphan.jpg"), "orphan");
    await Bun.write(path.join(root, "collision.jpg"), "new file");
    await Bun.write(path.join(quarantine, "collision.jpg"), "previous file");
    await Bun.write(path.join(root, "notes.txt"), "notes");
    await symlink("referenced.jpg", path.join(root, "alias.jpg"));

    const list = async () => (await request("{ maintenance { orphanedFiles } }")).maintenance.orphanedFiles;
    const move = async (quarantineOrphanedFiles: { dryRun?: boolean }) => (await request(`
      mutation Quarantine($input: MaintenanceInput!) {
        maintenance(input: $input) { dryRun affected }
      }
    `, {
      input: { quarantineOrphanedFiles },
    })).maintenance;

    expect(await list()).toEqual(["collision.jpg", "orphan.jpg"]);
    expect(await move({})).toEqual({ dryRun: true, affected: 2 });
    expect(await Bun.file(path.join(root, "orphan.jpg")).exists()).toBe(true);
    expect(await move({ dryRun: false })).toEqual({ dryRun: false, affected: 1 });
    expect(await Bun.file(path.join(root, "orphan.jpg")).exists()).toBe(false);
    expect(await Bun.file(path.join(quarantine, "orphan.jpg")).text()).toBe("orphan");
    expect(await Bun.file(path.join(quarantine, "collision.jpg")).text()).toBe("previous file");
    expect(await Bun.file(path.join(root, "referenced.jpg")).text()).toBe("referenced");
    expect(await list()).toEqual(["collision.jpg"]);
  });
});
