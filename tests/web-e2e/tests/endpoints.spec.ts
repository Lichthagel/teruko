import { expect, test } from "@playwright/test";
import { appNameFromProject, notFoundText, seededImage } from "./fixtures";

test.describe("server endpoints", () => {
  test("serves the original image", async ({ request }) => {
    const response = await request.get(`/img/${seededImage.filename}`);

    expect(response.status()).toBe(200);
    expect((await response.body()).byteLength).toBeGreaterThan(0);
  });

  test("serves converted image formats", async ({ request }) => {
    for (const format of ["original", "avif", "webp"] as const) {
      const response = await request.get(`/${seededImage.id}/${format}`);

      expect(response.status()).toBe(200);
      expect((await response.body()).byteLength).toBeGreaterThan(0);
    }
  });

  test("serves download headers without a body for HEAD", async ({ request }, testInfo) => {
    test.skip(appNameFromProject(testInfo.project.name) !== "web-qwik", "Covers the Qwik download handlers");
    for (const format of ["original", "avif", "webp"] as const) {
      const response = await request.head(`/${seededImage.id}/${format}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-disposition"]).toContain("attachment;");
      expect(await response.body()).toHaveLength(0);
    }
    expect((await request.head("/2147483647/original")).status()).toBe(404);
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
