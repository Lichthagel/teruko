import { expect, test } from "@playwright/test";

test.describe("gallery", () => {
  test("virtualizes paginated masonry and reflows on resize", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");

    let pagesFetched = 0;
    await page.route(/\/img\/image-(\d+)\.jpg$/, async (route) => {
      const id = Number(route.request().url().match(/image-(\d+)/)?.[1]);
      const height = id % 2
        ? 300
        : 500;
      await route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${height}"></svg>` });
    });
    await page.route(/\/graphql(?:\?|$)/, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const body = request.method() === "POST"
        ? request.postDataJSON()
        : undefined;
      const operation = body?.operationName ?? url.searchParams.get("operationName");
      if (operation !== "Images") {
        await route.continue();
        return;
      }
      const variables = body?.variables ?? JSON.parse(url.searchParams.get("variables") ?? "{}");
      const start = Number(variables.after ?? 0);
      pagesFetched++;
      const edges = Array.from({ length: 20 }, (_, index) => {
        const id = start + index + 1;
        return {
          __typename: "ImageEdge",
          cursor: String(id),
          node: {
            __typename: "Image",
            id,
            title: `Image ${id}`,
            filename: `image-${id}.jpg`,
            source: null,
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            width: 400,
            height: id % 2
              ? 300
              : 500,
            tags: [],
          },
        };
      });
      await route.fulfill({
        json: {
          data: {
            images: {
              __typename: "ImageConnection",
              edges,
              pageInfo: {
                __typename: "PageInfo",
                startCursor: String(start + 1),
                endCursor: String(start + 20),
                hasPreviousPage: start > 0,
                hasNextPage: start + 20 < 120,
              },
            },
          },
        },
      });
    });
    await page.goto("/");
    const cards = page.locator("[data-index]:has(a img)");
    await expect(cards.first()).toBeVisible();
    await expect.poll(async () => {
      const boxes = await cards.evaluateAll(elements => elements.slice(0, 2).map(element => element.getBoundingClientRect().toJSON()));
      return boxes.length === 2 && boxes[1]!.left >= boxes[0]!.right;
    }).toBe(true);
    for (let i = 0; i < 3; i++) {
      const previous = pagesFetched;
      await expect.poll(() => page.locator("[class*='sentinel']").evaluate(element => element.getBoundingClientRect().top - window.innerHeight)).toBeGreaterThan(500);
      await expect.poll(async () => {
        await page.locator("[class*='sentinel']").scrollIntoViewIfNeeded();
        return pagesFetched;
      }).toBeGreaterThan(previous);
    }
    await expect.poll(async () => Number(await cards.first().getAttribute("data-index"))).toBeGreaterThan(0);
    expect(await cards.count()).toBeLessThan(40);
    await page.setViewportSize({ width: 600, height: 800 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => {
      const boxes = await cards.evaluateAll(elements => elements.slice(0, 3).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, bottom: rect.bottom };
      }));
      return boxes.length >= 2 && Math.abs(boxes[0]!.left - boxes[1]!.left) < 1 && boxes[1]!.top >= boxes[0]!.bottom - 1;
    }).toBe(true);
  });

  test("renders navigation and image cards", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");

    await expect(page.getByRole("link", { name: "てる子" })).toHaveAttribute("href", /^(?:\.\/|\/)$/);

    const cards = page.locator("a:has(img[src^='/img/'])");
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(5);

    await expect.poll(async () => cards.first().locator("img").evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test("opens a detail page from an image card", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");

    const card = page.locator("a:has(img[src^='/img/'])").first();
    const href = await card.getAttribute("href");
    expect(href).toMatch(/^\/\d+$/);

    const id = href!.slice(1);
    await card.click();

    await expect(page).toHaveURL(new RegExp(`/${id}$`));
    await expect(page.locator("h1")).toHaveText(`Sample Image ${id}`);
  });

  test("hides stale tag suggestions while searching", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-solid-"), "Verifies Solid's async tag lookup");

    let releaseResponse: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    await page.route(/\/graphql\?.*operationName=TagSuggestions/, async (route) => {
      const variables = JSON.parse(new URL(route.request().url()).searchParams.get("variables") ?? "{}");
      if (variables.query === "por") {
        await pending;
      }
      await route.continue();
    });

    try {
      await page.goto("/");
      const search = page.getByPlaceholder("Search...");
      const suggestions = page.getByRole("listitem");
      await search.fill("nat");
      await expect(suggestions).toHaveText("nature");

      await search.fill("por");
      await expect(suggestions).toHaveCount(0);
      await search.press("Enter");
      await expect(search).toHaveValue("por");

      releaseResponse?.();
      await expect(suggestions).toHaveText("portrait");
    } finally {
      releaseResponse?.();
    }
  });
});
