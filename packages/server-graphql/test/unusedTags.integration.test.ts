import { SQL } from "bun";
import { expect, test } from "bun:test";
import process from "node:process";

const databaseUrl = process.env.TEST_DATABASE_URL;

test.skipIf(!databaseUrl)("previews and deletes unused tags through GraphQL", async () => {
  const admin = new SQL(databaseUrl!);
  const database = `maintenance_test_${crypto.randomUUID().replaceAll("-", "")}`;
  const previousUrl = process.env.DATABASE_URL;

  try {
    await admin`CREATE DATABASE ${admin(database)}`;
    try {
      const url = new URL(databaseUrl!);
      url.pathname = `/${database}`;
      process.env.DATABASE_URL = url.href;

      const { db, d_ImageToTag, dImage, dTag, dTagCategory, ensureDatabaseReady } = await import("server-db");
      // Exercise the same built entry point the applications consume.
      const { getYoga } = await import("server-graphql");
      await ensureDatabaseReady();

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

      const yoga = getYoga();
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
    } finally {
      if (previousUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previousUrl;
      }
      await admin`DROP DATABASE ${admin(database)} WITH (FORCE)`;
    }
  } finally {
    await admin.close();
  }
});
