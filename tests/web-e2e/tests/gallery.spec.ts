import { expect, test } from "@playwright/test";

test.describe("gallery", () => {
  test("virtualizes paginated masonry and reflows on resize", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");

    let pagesFetched = 0;
    let stalledRequests = 0;
    await page.route(/\/thumb\/image-(\d+)\.jpg$/, async (route) => {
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
      const stalled = start === 80;
      if (stalled) {
        stalledRequests++;
      }
      const edges = Array.from({ length: 20 }, (_, index) => {
        const id = (stalled
          ? start - 20
          : start) + index + 1;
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
                startCursor: edges[0]!.cursor,
                endCursor: edges.at(-1)!.cursor,
                hasPreviousPage: start > 0,
                hasNextPage: start + 20 < 120,
              },
            },
          },
        },
      });
    });
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    const cards = gallery.locator("[data-index]:has(a img)");
    await expect(cards.first()).toBeVisible();
    await expect.poll(() => cards.first().locator("img").evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(400);
    await expect.poll(async () => {
      const boxes = await cards.evaluateAll(elements => elements.slice(0, 2).map(element => element.getBoundingClientRect().toJSON()));
      return boxes.length === 2 && boxes[1]!.left >= boxes[0]!.right;
    }).toBe(true);
    for (let pageCount = 2; pageCount <= 4; pageCount++) {
      await expect.poll(async () => {
        await gallery.evaluate(element => window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight - 600));
        return pagesFetched;
      }).toBeGreaterThanOrEqual(pageCount);
    }
    await expect.poll(async () => Number(await cards.first().getAttribute("data-index"))).toBeGreaterThan(0);
    expect(await cards.count()).toBeLessThan(40);

    // The server advertises more results but returns only already loaded cards.
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return stalledRequests;
    }).toBe(1);
    await expect(gallery.locator("[data-index='79']")).toBeAttached();
    await expect(gallery.locator("[data-index='80']")).toHaveCount(0);
    await page.evaluate(() => window.scrollBy(0, -400));
    const getAnchor = () => cards.evaluateAll(elements => elements
      .map(element => ({
        id: (element as HTMLElement).dataset.imageId,
        rect: element.getBoundingClientRect(),
      }))
      .filter(({ rect }) => rect.bottom > 0 && rect.top < window.innerHeight)
      .sort((a, b) => a.rect.top - b.rect.top)
      .map(({ id, rect }) => ({ id, top: rect.top }))[0]);
    await expect.poll(getAnchor).toBeDefined();
    const anchor = await getAnchor();
    const restoredCard = page.locator(`[data-image-id="${anchor!.id}"]`);
    const detailHref = await restoredCard.locator("a").getAttribute("href");
    await restoredCard.locator("a").evaluate(link => (link as HTMLAnchorElement).click());
    await expect(page).toHaveURL(url => url.pathname === detailHref);
    // The URL can update before the detail route replaces the gallery.
    await expect(gallery).not.toBeAttached();
    await page.setViewportSize({ width: 700, height: 800 });
    await page.goBack();
    await expect(restoredCard).toBeInViewport();
    await expect.poll(async () => {
      const box = await restoredCard.boundingBox();
      return box
        ? Math.abs(box.y - anchor!.top)
        : Infinity;
    }).toBeLessThan(5);
    expect(stalledRequests).toBe(1);

    await restoredCard.locator("a").evaluate(link => (link as HTMLAnchorElement).click());
    await expect(page).toHaveURL(url => url.pathname === detailHref);
    await page.getByRole("link", { name: "てる子" }).click();
    await expect(page).toHaveURL(url => url.pathname === "/");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect.poll(async () => {
      const boxes = await cards.evaluateAll(elements => elements.slice(0, 3).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, bottom: rect.bottom };
      }));
      return boxes.length >= 2 && Math.abs(boxes[0]!.left - boxes[1]!.left) < 1 && boxes[1]!.top >= boxes[0]!.bottom - 1;
    }).toBe(true);
  });

  test("deduplicates image IDs repeated within one page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.route(/\/thumb\/image_(\d+)\.jpg$/, route => route.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"400\" height=\"600\"/>" }));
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
      const repeated = start === 20;
      const edges = Array.from({ length: 20 }, (_, index) => {
        const id = repeated
          ? 44
          : 64 - start - index;
        return {
          __typename: "ImageEdge",
          cursor: String(start + index + 1),
          node: {
            __typename: "Image",
            id,
            title: `Image ${id}`,
            filename: `image_${String(id).padStart(3, "0")}.jpg`,
            source: null,
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            width: 400,
            height: 600,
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
                startCursor: edges[0]!.cursor,
                endCursor: edges.at(-1)!.cursor,
                hasPreviousPage: start > 0,
                hasNextPage: !repeated && start + edges.length < 64,
              },
            },
          },
        },
      });
    });

    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    await expect.poll(() => gallery.locator("a img").first().evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(400);
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return Number(await gallery.getAttribute("data-gallery-count"));
    }).toBe(21);
  });

  test("renders navigation and image cards", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");

    await expect(page.getByRole("link", { name: "てる子" })).toHaveAttribute("href", /^(?:\.\/|\/)$/);

    const cards = page.locator("a:has(img[src^='/thumb/'])");
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(5);

    await expect.poll(async () => cards.first().locator("img").evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test("opens a detail page from an image card", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");

    const card = page.locator("a:has(img[src^='/thumb/'])").first();
    const href = await card.getAttribute("href");
    expect(href).toMatch(/^\/\d+$/);

    const id = href!.slice(1);
    await card.click();

    await expect(page).toHaveURL(new RegExp(`/${id}$`));
    await expect(page.locator("h1")).toHaveText(`Sample Image ${id}`);
  });

  test("updates the Solid gallery when sort and tags change in place", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-solid-"), "Verifies Solid's gallery filter reactivity");
    await page.goto("/");

    const cards = page.locator("[data-index]:has(a img[src^='/thumb/'])");
    const firstLink = cards.first().locator("a");
    await expect(firstLink).toBeVisible();
    const newest = await firstLink.getAttribute("href");

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => Number(await cards.first().getAttribute("data-index"))).toBeGreaterThan(0);
    await page.getByRole("combobox").selectOption("OLDEST");
    await expect(cards.first()).toHaveAttribute("data-index", "0");
    await expect(firstLink).not.toHaveAttribute("href", newest!);

    const tag = "nature";
    await expect(cards.filter({
      hasNot: page.getByRole("button", { name: tag, exact: true }),
    }).first()).toBeVisible();
    const search = page.getByPlaceholder("Search...");
    await search.fill("nat");
    await expect(page.getByRole("listitem")).toHaveText(tag);
    await search.press("Enter");
    await expect(cards.first()).toBeVisible();
    await expect(cards.filter({
      hasNot: page.getByRole("button", { name: tag, exact: true }),
    })).toHaveCount(0);

    await search.press("Escape");
    await expect(cards.filter({
      hasNot: page.getByRole("button", { name: tag, exact: true }),
    }).first()).toBeVisible();
    await page.getByRole("combobox").selectOption("NEWEST");
    await expect(firstLink).toHaveAttribute("href", newest!);
  });

  test("resumes the Solid Newest refresh after Back", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-solid-"), "Verifies Solid's timed refresh");
    await page.clock.install();
    await page.goto("/");

    const firstLink = page.locator("[data-index='0'] a");
    await expect(firstLink).toBeVisible();
    const href = await firstLink.getAttribute("href");
    await firstLink.click();
    await expect(page).toHaveURL(url => url.pathname === href);
    await page.goBack();
    await expect(firstLink).toBeVisible();

    const refresh = page.waitForRequest((request) => {
      const url = new URL(request.url());
      if (url.pathname !== "/graphql" || url.searchParams.get("operationName") !== "Images") {
        return false;
      }
      const variables = JSON.parse(url.searchParams.get("variables") ?? "{}");
      return !variables.after;
    });
    await page.clock.fastForward(20_001);
    await refresh;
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
