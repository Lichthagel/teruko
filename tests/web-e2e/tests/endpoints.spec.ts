import { expect, test } from "@playwright/test";
import { appNameFromProject, notFoundText, seededImage } from "./fixtures";

test.describe("server endpoints", () => {
  test("serves the original image", async ({ request }) => {
    const response = await request.get(`/img/${seededImage.filename}`);

    expect(response.status()).toBe(200);
    expect((await response.body()).byteLength).toBeGreaterThan(0);
  });

  test("serves and revalidates a WebP thumbnail", async ({ request }) => {
    const url = `/thumb/${seededImage.filename}`;
    const response = await request.get(url);

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/webp");
    expect((await response.body()).toString("ascii", 8, 12)).toBe("WEBP");
    const etag = response.headers().etag;
    expect(etag).toBeTruthy();
    expect((await request.get(url, {
      headers: { "If-None-Match": etag! },
    })).status()).toBe(304);
  });

  test("serves converted image formats", async ({ request }) => {
    const original = await request.get(`/img/${seededImage.filename}`);
    for (const format of ["original", "avif", "webp"] as const) {
      const response = await request.get(`/${seededImage.id}/${format}`);

      expect(response.status()).toBe(200);
      const filename = format === "original"
        ? seededImage.filename
        : seededImage.filename.replace(/\.jpg$/, `.${format}`);
      expect(response.headers()["content-disposition"]).toBe(`attachment; filename=${filename}`);
      expect((await response.body()).byteLength).toBeGreaterThan(0);
      if (format === "original") {
        expect(await response.body()).toEqual(await original.body());
      }
    }
  });

  test("returns 404 for missing image files", async ({ request }) => {
    expect((await request.get("/img/does-not-exist.jpg")).status()).toBe(404);
    expect((await request.get("/thumb/does-not-exist.jpg")).status()).toBe(404);
  });

  test("responds to GraphQL queries", async ({ request }) => {
    const response = await request.post("/graphql", {
      data: {
        query: "{ images(first: 3) { edges { node { id title } } } }",
      },
    });
    const result = await response.json();

    expect(response.status()).toBe(200);
    expect(result.errors).toBeUndefined();
    expect(result.data.images.edges).toHaveLength(3);
  });

  test("paginates one Random ordering without repeating or skipping images", async ({ request }) => {
    type Connection = {
      edges: { cursor: string; node: { id: string } }[];
      pageInfo: { hasNextPage: boolean };
    };
    const fetchPage = async (variables: { first?: number; after?: string; last?: number; before?: string }): Promise<Connection> => {
      const response = await request.post("/graphql", {
        data: {
          query: `query RandomImages($first: Int, $after: String, $last: Int, $before: String) {
            images(random: true, first: $first, after: $after, last: $last, before: $before) {
              edges { cursor node { id tags { slug } } }
              pageInfo { hasNextPage }
            }
          }`,
          variables,
        },
      });
      expect(response.ok()).toBe(true);
      const result = await response.json();
      expect(result.errors).toBeUndefined();
      return result.data.images;
    };

    const first = await fetchPage({ first: 20 });
    const second = await fetchPage({ first: 20, after: first.edges.at(-1)!.cursor });
    const third = await fetchPage({ first: 20, after: second.edges.at(-1)!.cursor });
    const fourth = await fetchPage({ first: 20, after: third.edges.at(-1)!.cursor });
    expect([first, second, third, fourth].map(page => page.edges.length)).toEqual([20, 20, 20, 4]);
    const ids = [first, second, third, fourth].flatMap(page => page.edges.map(edge => edge.node.id));
    expect(new Set(ids).size).toBe(64);
    expect(fourth.pageInfo.hasNextPage).toBe(false);

    const backward = await fetchPage({ last: 20, before: second.edges[0]!.cursor });
    expect(backward.edges).toEqual(first.edges);
  });

  test("handles unknown image IDs", async ({ page }, testInfo) => {
    await page.goto("/999999");

    const expectedText = notFoundText[appNameFromProject(testInfo.project.name)];
    if (expectedText) {
      await expect(page.locator("body")).toContainText(expectedText);
    } else {
      await expect(page.locator("h1")).toHaveCount(0);
      await expect(page.locator("img[src^='/img/']")).toHaveCount(0);
    }
  });
});
