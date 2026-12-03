import { test as base, expect } from "@playwright/test";

const test = base.extend<{ galleryFixture: "standard" | "duplicates" | "masonry" }>({
  galleryFixture: [
    "standard",
    { option: true },
  ],
});

const imageHeight = (id: number, fixture: "standard" | "duplicates" | "masonry") => {
  if (fixture === "masonry") {
    return id === 240
      ? 8000
      : 80;
  }
  return (64 - id) % 3 === 0
    ? 1200
    : 600;
};

test.describe("virtual gallery", () => {
  test.beforeEach(async ({ page, galleryFixture }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA hydration issue");
    await page.route("**/img/*", (route) => {
      const id = Number(/img_(\d+)/.exec(route.request().url())?.[1]);
      const height = imageHeight(id, galleryFixture);
      return route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}"/>`,
      });
    });
    // Deterministic pages isolate virtualization from database cursor ordering and refreshes.
    await page.route("**/graphql*", async (route) => {
      const request = route.request();
      const params = new URL(request.url()).searchParams;
      const operation = request.method() === "POST"
        ? request.postDataJSON()
        : Object.fromEntries(params);
      if (operation.operationName !== "Images" && !operation.query?.includes("query Images(")) {
        await route.continue();
        return;
      }
      const variables = typeof operation.variables === "string"
        ? JSON.parse(operation.variables)
        : operation.variables;
      const duplicate = galleryFixture === "duplicates" && variables.random;
      const start = duplicate
        ? 0
        : Number(variables.after ?? variables.before ?? 0);
      const total = galleryFixture === "masonry"
        ? 240
        : duplicate ? 21 : 64;
      const edges = Array.from({
        length: Math.min(20, total - start),
      }, (_, index) => {
        const position = start + index;
        const id = total - position;
        return {
          __typename: "ImageEdge",
          cursor: String(position + 1),
          node: {
            __typename: "Image",
            id,
            title: `Sample Image ${id}`,
            filename: `img_${String(id).padStart(3, "0")}.jpg`,
            width: 800,
            height: imageHeight(id, galleryFixture),
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            source: null,
            tags: [],
          },
        };
      });
      await route.fulfill({
        json: {
          data: {
            images: {
              __typename: "QueryImagesConnection",
              edges,
              pageInfo: {
                __typename: "PageInfo",
                startCursor: edges[0]?.cursor ?? "",
                endCursor: edges.at(-1)?.cursor ?? "",
                hasPreviousPage: start > 0,
                hasNextPage: start + edges.length < total,
              },
            },
          },
        },
      });
    });
  });

  for (const returnVia of ["back", "home", "random"] as const) {
    test(`retains loaded pages and restores scroll via ${returnVia}`, async ({ page }) => {
      await page.goto("/");
      if (returnVia === "random") {
        await page.locator("select").selectOption("RANDOM");
      }
      const gallery = page.locator("[data-gallery]");
      await expect(gallery.locator("[data-index]").first()).toBeVisible();
      for (let i = 0; i < 3; i++) {
        await expect.poll(async () => {
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          return Number(await gallery.getAttribute("data-gallery-count"));
        }).toBeGreaterThanOrEqual(Math.min(40 + i * 20, 64));
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight - 1000));
      await expect.poll(() => gallery.locator("[data-index]").evaluateAll(nodes => Math.max(...nodes.map(node => Number(node.getAttribute("data-index")))))).toBeGreaterThan(50);
      const index = await gallery.locator("[data-index]").evaluateAll(nodes => nodes.find((node) => {
        const rect = node.getBoundingClientRect();
        return rect.bottom > 100 && rect.top < window.innerHeight - 100;
      })?.getAttribute("data-index"));
      expect(index).toBeTruthy();
      const card = gallery.locator(`[data-index="${index}"] a`).first();
      const href = await card.getAttribute("href");
      const offset = await page.evaluate(() => window.scrollY);
      const count = await gallery.locator("[data-index]").count();
      expect(count).toBeLessThan(40);
      const box = await card.boundingBox();
      expect(box).toBeTruthy();
      await page.mouse.click(box!.x + 20, Math.max(10, box!.y) + 20);
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      if (returnVia !== "home") {
        await page.goBack();
      } else {
        await page.getByRole("link", { name: "てる子" }).click();
      }
      await expect(page).toHaveURL(/\/$/);
      await expect(gallery).toHaveAttribute("data-gallery-count", "64");
      await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - offset)).toBeLessThan(8);
      await expect(gallery.locator(`[data-index="${index}"] a`).first()).toHaveAttribute("href", href!);
      expect(await gallery.locator("[data-index]").count()).toBeLessThan(40);
    });
  }

  test("changing sort clears the old position and loaded pages", async ({ page }) => {
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect(gallery.locator("[data-index]").first()).toBeVisible();
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return Number(await gallery.getAttribute("data-gallery-count"));
    }).toBeGreaterThanOrEqual(40);
    await page.locator("select").evaluate((node) => {
      (node as HTMLSelectElement).value = "OLDEST";
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(10);
    await expect(gallery.locator("[data-index=\"0\"]")).toBeVisible();
    await expect(gallery).toHaveAttribute("data-gallery-count", "20");
  });

  test("uses one column on mobile and reflows after resizing", async ({ page }) => {
    const resizeErrors: string[] = [];
    page.on("pageerror", error => resizeErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("ResizeObserver loop"))
        resizeErrors.push(message.text());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect(gallery.locator("[data-index]").first()).toBeVisible();
    await expect.poll(() => gallery.evaluate(node => getComputedStyle(node).getPropertyValue("--gallery-columns").trim())).toBe("1");
    await page.setViewportSize({ width: 1500, height: 900 });
    await expect.poll(() => gallery.evaluate(node => getComputedStyle(node).getPropertyValue("--gallery-columns").trim())).toBe("3");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => Number(await gallery.getAttribute("data-gallery-count"))).toBeGreaterThan(20);
    expect(resizeErrors).toEqual([]);
  });

  test("keeps the same image in view during a width-only resize", async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 840 });
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect(gallery.locator("[data-index=\"0\"]")).toBeVisible();
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return Number(await gallery.getAttribute("data-gallery-count"));
    }).toBeGreaterThanOrEqual(40);
    const card = gallery.locator("[data-index=\"24\"]");
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, 17_000));
      return card.count();
    }).toBe(1);
    await card.evaluate(node => node.scrollIntoView({ block: "start" }));
    const isInView = () => card.evaluateAll(nodes => nodes.some((node) => {
      const rect = node.getBoundingClientRect();
      return rect.top < window.innerHeight && rect.bottom > 0;
    }));
    await expect.poll(isInView).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(isInView).toBe(true);
  });

  test("retains loaded pages after returning from a card near the top", async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 840 });
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect(gallery.locator("[data-index=\"0\"]")).toBeVisible();
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return Number(await gallery.getAttribute("data-gallery-count"));
    }).toBeGreaterThanOrEqual(40);
    await page.evaluate(() => window.scrollTo(0, 0));
    const first = gallery.locator("[data-index=\"0\"] a");
    await first.click();
    await expect(page).toHaveURL(/\/64$/);
    await page.getByRole("link", { name: "てる子" }).click();
    await expect(gallery).toHaveAttribute("data-gallery-count", /^[4-9]\d$/);
  });

  test("keeps focus on a Solid card when another page arrives", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-solid-"), "Verifies Solid's keyed card rendering");
    await page.setViewportSize({ width: 760, height: 840 });
    let releasePage!: () => void;
    const pending = new Promise<void>((resolve) => {
      releasePage = resolve;
    });
    const nextPage = /[?&]variables=[^&]*%22after%22%3A%2220%22/;
    await page.route(nextPage, async (route) => {
      await pending;
      await route.fallback();
    });
    try {
      await page.goto("/");
      const gallery = page.locator("[data-gallery]");
      const first = gallery.locator("[data-index=\"0\"] a");
      await expect(first).toBeVisible();
      const request = page.waitForRequest(nextPage);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await request;
      await page.evaluate(() => window.scrollTo(0, 0));
      await first.focus();
      releasePage();
      await expect(gallery).toHaveAttribute("data-gallery-count", "40");
      await expect(first).toBeFocused();
    } finally {
      releasePage();
    }
  });

  test("clears the gallery when a refresh returns zero matches", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-solid-"), "Verifies Solid's timed refresh");
    await page.clock.install();
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect(gallery.locator("[data-index=\"0\"]")).toBeVisible();
    await page.route(/\/graphql\?.*operationName=Images/, route => route.fulfill({
      json: {
        data: {
          images: {
            __typename: "QueryImagesConnection",
            edges: [],
            pageInfo: {
              __typename: "PageInfo",
              startCursor: "",
              endCursor: "",
              hasPreviousPage: false,
              hasNextPage: false,
            },
          },
        },
      },
    }));
    await page.clock.fastForward(21_000);
    await expect(gallery).toHaveAttribute("data-gallery-count", "0");
  });

  test.describe("duplicate Random page", () => {
    test.use({ galleryFixture: "duplicates" });

    test("keeps the gallery responsive when a page makes no progress", async ({ page }) => {
      await page.goto("/");
      const select = page.locator("select");
      const gallery = page.locator("[data-gallery]");
      await expect(gallery.locator("a[href=\"/64\"]")).toBeVisible();
      await select.selectOption("RANDOM");
      await expect(gallery.locator("a[href=\"/21\"]")).toBeVisible();
      const pageResponse = page.waitForResponse(response => response.request().url().includes("%22after%22%3A%2220%22") || response.request().postData()?.includes("\"after\":\"20\"") === true);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await pageResponse;
      await select.selectOption("OLDEST");
      await expect(gallery.locator("a[href=\"/64\"]")).toBeVisible();
    });
  });

  test.describe("uneven masonry", () => {
    test.use({ galleryFixture: "masonry" });

    test("keeps rendering bounded with an extreme mix of aspect ratios", async ({ page }) => {
      await page.setViewportSize({ width: 1568, height: 900 });
      await page.goto("/");
      const gallery = page.locator("[data-gallery]");
      await expect(gallery.locator("[data-index=\"0\"]")).toBeVisible();
      await expect.poll(async () => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        return Number(await gallery.getAttribute("data-gallery-count"));
      }).toBe(240);
      await page.evaluate(() => window.scrollTo(0, 3110));
      await expect.poll(() => gallery.locator("[data-index]").count()).toBeLessThan(80);
    });
  });
});
