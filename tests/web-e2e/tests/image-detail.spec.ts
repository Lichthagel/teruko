import type { Response } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { seededImage } from "./fixtures";

const isImagesResponse = (response: Response) => {
  const request = response.request();
  const url = new URL(request.url());
  const operation = request.method() === "POST"
    ? request.postDataJSON().operationName
    : url.searchParams.get("operationName");
  return url.pathname === "/graphql" && operation === "Images";
};

const getImagesVariables = (response: Response) => {
  const request = response.request();
  return request.method() === "POST"
    ? request.postDataJSON().variables
    : JSON.parse(new URL(request.url()).searchParams.get("variables") ?? "{}");
};

test.describe("image detail", () => {
  test("reserves the fitted portrait size before the image loads", async ({ page }) => {
    // Seed image 5 is 800 x 1200.
    const src = "/img/img_005.jpg";
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(src, async (route) => {
      await pending;
      await route.continue();
    });
    await page.goto("/5", { waitUntil: "domcontentloaded" });
    const image = page.locator(`img[src="${src}"]`);
    try {
      for (const [width, height, boxWidth, boxHeight] of [
        [1000, 1400, 800, 1200],
        [1000, 900, 800, 900],
        [414, 846, 414, 621],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(image).toHaveCSS("width", `${boxWidth}px`);
        await expect(image).toHaveCSS("height", `${boxHeight}px`);
        await expect(image.locator("..")).toHaveCSS("height", `${boxHeight}px`);
      }
    } finally {
      release();
    }
    await image.evaluate(element => (element as HTMLImageElement).decode());
    await expect(image.locator("..")).toHaveCSS("height", "621px");
  });

  test("renders image metadata and download links", async ({ page }) => {
    await page.goto(`/${seededImage.id}`);

    await expect(page).toHaveTitle(/てる子/);
    await expect(page.locator("h1")).toHaveText(seededImage.title);
    const image = page.locator(`img[src="/img/${seededImage.filename}"]`);
    await expect(image).toBeVisible();
    await expect.poll(async () => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText("Created At:")).toBeVisible();

    for (const format of ["original", "avif", "webp"]) {
      await expect(page.locator(`a[href="/${seededImage.id}/${format}"]`)).toBeVisible();
    }
  });

  for (const sort of ["NEWEST", "OLDEST", "RANDOM"] as const) {
    test(`navigates through the ${sort} gallery order`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA gallery hydration issue");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("**/img/*", route => route.fulfill({
        contentType: "image/svg+xml",
        body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
      }));
      await page.goto("/");
      if (sort !== "NEWEST") {
        const sortedPage = page.waitForResponse((response) => {
          if (!isImagesResponse(response)) {
            return false;
          }
          const variables = getImagesVariables(response);
          return sort === "OLDEST"
            ? variables.last === 20
            : variables.random === true;
        });
        await page.locator("select").selectOption(sort);
        await sortedPage;
      }

      const gallery = page.locator("[data-gallery]");
      const hrefs: string[] = [];
      for (let index = 0; index < 3; index++) {
        const card = gallery.locator(`[data-index="${index}"] a:has(img)`);
        await expect(card).toBeVisible();
        hrefs.push((await card.getAttribute("href"))!);
      }

      const firstLink = gallery.locator("[data-index='0'] a:has(img)");
      await firstLink.click();
      const viewer = page.locator("[data-image-id][aria-busy]");
      const expectImage = async (index: number) => {
        const id = hrefs[index]!.slice(1);
        await expect(page).toHaveURL(new RegExp(`${hrefs[index]}$`));
        await expect(viewer).toHaveAttribute("data-image-id", id);
        await expect(page.locator("h1")).toHaveText(`Sample Image ${id}`);
      };
      const previous = page.locator("button[data-side-control='previous']");
      const next = page.locator("button[data-side-control='next']");

      await expectImage(0);
      await expect(previous).toHaveCount(0);
      await expect(next).toBeVisible();
      await page.keyboard.press("ArrowRight");
      await expectImage(1);
      await expect(previous).toBeVisible();
      await page.keyboard.press("ArrowLeft");
      await expectImage(0);
      await next.click();
      await expectImage(1);
      await page.locator("[data-image-id][aria-busy] button[data-direction='next']:not([data-side-control])").click();
      await expectImage(2);
      await previous.click();
      await expectImage(1);
    });
  }

  test("loads the next gallery page when navigating beyond loaded images", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA gallery hydration issue");
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.route("**/graphql*", async (route) => {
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
      const edges = Array.from({
        length: Math.min(20, 21 - start),
      }, (_, index) => {
        const id = start + index + 1;
        return {
          __typename: "ImageEdge",
          cursor: String(id),
          node: {
            __typename: "Image",
            id,
            title: `Sample Image ${id}`,
            source: null,
            filename: `img_${String(id).padStart(3, "0")}.jpg`,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            width: 800,
            height: 600,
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
                // Simulate the remaining results disappearing after page two.
                hasNextPage: edges.length > 0,
              },
            },
          },
        },
      });
    });
    const firstPageResponse = page.waitForResponse(response =>
      isImagesResponse(response)
      && !getImagesVariables(response).after
      && !getImagesVariables(response).before,
    );
    await page.goto("/");
    const firstPage = await (await firstPageResponse).json();
    const firstEdges = firstPage.data.images.edges;
    const gallery = page.locator("[data-gallery]");
    await expect(gallery).toHaveAttribute("data-gallery-count", "20");
    const firstHref = await gallery.locator("[data-index='0'] a:has(img)").getAttribute("href");
    const firstIndex = firstEdges.findIndex((edge: { node: { id: string | number } }) => String(edge.node.id) === firstHref?.slice(1));
    expect(firstIndex).toBeGreaterThanOrEqual(0);
    await gallery.locator("[data-index='0'] a:has(img)").click();
    await expect(page.locator("h1")).toHaveText(firstEdges[firstIndex]!.node.title);
    const next = page.locator("button[data-direction='next']").last();
    await expect(next).toBeEnabled();
    const nextPageResponse = page.waitForResponse((response) => {
      if (!isImagesResponse(response)) {
        return false;
      }
      const variables = getImagesVariables(response);
      return variables.after === firstEdges.at(-1)!.cursor;
    });
    const preloadedImage = page.waitForRequest("**/img/img_021.jpg");
    for (let index = firstIndex + 1; index < firstEdges.length; index++) {
      await next.click();
      await expect(page.locator("h1")).toHaveText(firstEdges[index]!.node.title);
    }

    const nextPage = await (await nextPageResponse).json();
    expect(nextPage.errors).toBeUndefined();
    expect(nextPage.data.images.edges).not.toHaveLength(0);
    await preloadedImage;
    await expect(page.locator("h1")).toHaveText(firstEdges.at(-1)!.node.title);
    await next.click();
    await expect(page.locator("h1")).toHaveText(nextPage.data.images.edges[0]!.node.title);
    await next.click();
    await expect(next).toHaveCount(0);
    await expect(page.locator("[data-image-id][aria-busy] [role='status']")).toBeEmpty();
    await expect(page.locator("button[data-side-control='previous']")).toBeVisible();
  });

  test("crossfades and centers the next image after a slow decode", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA gallery hydration issue");
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"><rect width=\"800\" height=\"600\" fill=\"teal\"/></svg>",
    }));
    await page.goto("/");
    test.skip(!await page.evaluate(() => typeof document.startViewTransition === "function"), "View Transitions API unavailable");
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = async function () {
        if (!this.isConnected) {
          await new Promise(resolve => setTimeout(resolve, 750));
        }
        await decode.call(this);
      };
      document.startViewTransition = (update) => {
        const transition = start(update);
        void transition.ready.then(() => {
          const fades = document.getAnimations().filter(animation => animation instanceof CSSAnimation
            && animation.effect instanceof KeyframeEffect
            && animation.effect.getTiming().iterations === 1
            && animation.effect.getKeyframes().some(frame => frame.opacity !== undefined));
          document.documentElement.dataset.imageFades = String(fades.length);
        }, (error: Error) => {
          document.documentElement.dataset.imageFades = error.message;
        });
        return transition;
      };
    });
    const cards = page.locator("[data-gallery] [data-index] a:has(img)");
    const target = await cards.nth(1).getAttribute("href");
    await cards.first().click();
    const image = page.locator("[data-image-id][aria-busy] img");
    const distanceFromCenter = () => image.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return Math.abs(bounds.top + bounds.height / 2 - window.innerHeight / 2);
    });
    await expect.poll(distanceFromCenter).toBeLessThan(2);
    await page.locator("h1").evaluate(heading => heading.scrollIntoView({ behavior: "instant", block: "end" }));
    await expect.poll(distanceFromCenter).toBeGreaterThan(10);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(target!);
    await expect(page.locator("html")).toHaveAttribute("data-image-fades", "2");
    await expect.poll(distanceFromCenter).toBeLessThan(2);
  });

  test("shows loading and preserves queued navigation during a decode", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("web-tanstack-react-"), "Regression for the React navigation controller");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.goto("/");
    test.skip(!await page.evaluate(() => typeof document.startViewTransition === "function"), "View Transitions API unavailable");
    await page.evaluate(() => {
      const decode = HTMLImageElement.prototype.decode;
      const ready = new Promise<void>((resolve) => {
        document.addEventListener("release-test-decode", () => resolve(), { once: true });
      });
      HTMLImageElement.prototype.decode = async function () {
        if (!this.isConnected) {
          await ready;
        }
        await decode.call(this);
      };
    });

    const cards = page.locator("[data-gallery] [data-index] a:has(img)");
    const first = await cards.first().getAttribute("href");
    const third = await cards.nth(2).getAttribute("href");
    await cards.first().click();
    await expect(page.locator("button[data-side-control='next']")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    const loadingBar = page.locator("div[class*='_bar_'][class*='_busy_']");
    await expect(loadingBar).toBeVisible();
    await expect(page).toHaveURL(first!);
    await page.keyboard.press("ArrowRight");
    await page.evaluate(() => document.dispatchEvent(new Event("release-test-decode")));
    await expect(page).toHaveURL(third!);
    await expect(loadingBar).toHaveCount(0);
  });

  test("keeps the loading bar visible until the incoming image settles without a transition", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA gallery hydration issue");
    await page.emulateMedia({ reducedMotion: "reduce" });
    let selectImage!: (src: string | null) => void;
    const selectedImage = new Promise<string | null>((resolve) => {
      selectImage = resolve;
    });
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Hold the original even if detail navigation preloads it.
    await page.route("**/img/*", async (route) => {
      if (new URL(route.request().url()).pathname === await selectedImage) {
        await pending;
        await route.abort();
      } else {
        await route.continue();
      }
    });
    const loadingBar = page.locator("div[class*='_bar_'][class*='_busy_']");
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const cards = page.locator("[data-gallery] [data-index] a:has(img)");
      const target = await cards.nth(1).getAttribute("href");
      const thumbnail = await cards.nth(1).locator("img").getAttribute("src");
      selectImage(thumbnail!.replace(/^\/thumb\//, "/img/"));
      await cards.first().click();
      const viewer = page.locator("[data-image-id][aria-busy]");
      await expect(viewer.locator("img")).toBeVisible();
      await page.keyboard.press("ArrowRight");
      await expect(page).toHaveURL(target!);
      await expect(viewer).toHaveAttribute("data-image-id", target!.slice(1));
      await expect(viewer).toHaveAttribute("aria-busy", "false");
      await expect(loadingBar).toBeVisible();
    } finally {
      selectImage(null);
      release();
    }
    await expect(loadingBar).toHaveCount(0);
  });

  test("does not invent a navigation order for a direct detail link", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.goto(`/${seededImage.id}`);
    await expect(page.locator("h1")).toHaveText(seededImage.title);
    const viewer = page.locator("[data-image-id][aria-busy]");
    await expect(viewer.locator("img")).toBeVisible();
    await expect(viewer.locator("button[data-side-control]")).toHaveCount(0);
    await expect(viewer.locator("button[data-direction='next']")).toHaveCount(0);
    await viewer.locator("img").click();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`/${seededImage.id}$`));
  });

  test("reveals the side chevrons only over their page edges", async ({ page }) => {
    await page.setViewportSize({ width: 2200, height: 900 });
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.goto("/");
    const secondCard = page.locator("[data-index='1']");
    const secondId = await secondCard.getAttribute("data-image-id");
    await secondCard.locator("a:has(img)").click();
    await expect(page).toHaveURL(`/${secondId}`);
    const viewer = page.locator("[data-image-id][aria-busy]");
    const previous = viewer.locator("button[data-side-control='previous']");
    const next = viewer.locator("button[data-side-control='next']");
    const opacity = (button: typeof previous) => button.evaluate(node => getComputedStyle(node).opacity);
    const viewerBox = await viewer.boundingBox();
    const imageBox = await viewer.locator("img").boundingBox();
    const previousBox = await previous.boundingBox();
    const nextBox = await next.boundingBox();
    expect(viewerBox && imageBox && previousBox && nextBox).toBeTruthy();
    const positioning = (button: typeof previous) => button.evaluate((node) => {
      const style = getComputedStyle(node);
      return { position: style.position, top: style.top, bottom: style.bottom };
    });
    expect(await positioning(previous)).toEqual({ position: "absolute", top: "0px", bottom: "0px" });
    expect(await positioning(next)).toEqual({ position: "absolute", top: "0px", bottom: "0px" });
    expect(imageBox!.width).toBeLessThan(viewerBox!.width);
    expect(previousBox!.x).toBeCloseTo(viewerBox!.x);
    expect(nextBox!.x + nextBox!.width).toBeCloseTo(viewerBox!.x + viewerBox!.width);

    await page.mouse.move(imageBox!.x + imageBox!.width / 2, imageBox!.y + imageBox!.height / 2);
    await expect.poll(() => opacity(previous)).toBe("0");
    await expect.poll(() => opacity(next)).toBe("0");

    await page.mouse.move(previousBox!.x + previousBox!.width / 2, previousBox!.y + previousBox!.height / 2);
    await expect.poll(() => opacity(previous)).toBe("1");
    await expect.poll(() => opacity(next)).toBe("0");

    await page.mouse.move(nextBox!.x + nextBox!.width / 2, nextBox!.y + nextBox!.height / 2);
    await expect.poll(() => opacity(previous)).toBe("0");
    await expect.poll(() => opacity(next)).toBe("1");
  });

  test.describe("touch navigation", () => {
    test.use({
      hasTouch: true,
      viewport: { width: 390, height: 900 },
    });

    test("hides idle chevrons and keeps the edge controls tappable", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Existing Nuxt production SPA gallery hydration issue");
      await page.goto("/");
      const cards = page.locator("[data-gallery] [data-index] a:has(img)");
      const first = await cards.first().getAttribute("href");
      await cards.nth(1).tap();
      const previous = page.locator("button[data-side-control='previous']");
      const next = page.locator("button[data-side-control='next']");
      await expect(previous).toHaveCSS("opacity", "0");
      await expect(next).toHaveCSS("opacity", "0");
      await previous.tap();
      await expect(page).toHaveURL(first!);
      await expect(next).toHaveCSS("opacity", "0");
    });
  });

  test("restores detail navigation after returning from a filtered gallery", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    const cards = gallery.locator("[data-index] a:has(img)");
    await expect(cards.nth(2)).toBeVisible();
    const target = await cards.nth(2).getAttribute("href");
    await cards.first().click();
    const next = page.locator("button[data-side-control='next']");
    await next.click();
    await expect(page.locator("button[data-side-control='previous']")).toBeVisible();
    const detailUrl = page.url();
    const tag = page.locator("button:has(span)").first();
    const slug = (await tag.textContent())!.trim();
    await tag.click();
    await expect(gallery.locator("[data-index]").first()).toBeVisible();
    const filteredFirst = await cards.first().getAttribute("href");
    await page.goBack();
    await expect(page).toHaveURL(detailUrl);
    await expect(next).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(target!);
    await page.goBack();
    const restored = gallery.locator("[data-index='2']");
    await expect(restored).toHaveAttribute("data-image-id", target!.slice(1));
    await expect(restored).toBeInViewport();

    await page.goForward();
    await expect(page).toHaveURL(target!);
    await expect(next).toBeVisible();
    await page.goForward();
    await expect(cards.first()).toHaveAttribute("href", filteredFirst!);
    await expect(page.getByText(slug, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  });

  test("does not reuse a pre-reload gallery snapshot for a different gallery", async ({ page }) => {
    await page.goto("/");
    const first = page.locator("[data-gallery] [data-index='0'] a:has(img)");
    const original = await first.getAttribute("href");
    await first.click();
    const tag = page.locator("button:has(span)").first();
    await expect(tag).toBeVisible();
    await expect.poll(() => page.evaluate(() => history.state.terukoDetailGallery)).toBeTruthy();
    const originalKey = await page.evaluate(() => history.state.terukoDetailGallery);
    await page.reload();
    await tag.click();
    await first.click();
    await expect(tag).toBeVisible();
    await page.goBack();
    await expect(first).toBeVisible();
    expect(await page.evaluate(() => history.state.terukoGallery)).not.toBe(originalKey);
    await page.goBack();
    await expect(page).toHaveURL(original!);
    await expect(tag).toBeVisible();
    await expect(page.locator("[data-side-control]")).toHaveCount(0);
    await page.goBack();
    await expect(first).toHaveAttribute("href", original!);
  });

  test("keeps focus on the next chevron for repeated Enter presses", async ({ page }) => {
    await page.goto("/");
    const cards = page.locator("[data-gallery] [data-index] a:has(img)");
    const second = await cards.nth(1).getAttribute("href");
    const third = await cards.nth(2).getAttribute("href");
    await cards.first().click();
    const next = page.locator("button[data-side-control='next']");
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(second!);
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(third!);
  });

  test("replaces detail history while navigating and returns to the gallery", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.goto("/");
    const gallery = page.locator("[data-gallery]");
    const target = gallery.locator("[data-index='3']");
    const targetId = await target.getAttribute("data-image-id");
    await expect(target).not.toBeInViewport();
    const firstId = await gallery.locator("[data-index='0']").getAttribute("data-image-id");
    await gallery.locator("[data-index='0'] a:has(img)").click();
    await expect(page).toHaveURL(`/${firstId}`);
    await expect(page.locator("[data-image-id][aria-busy]")).toHaveAttribute("data-image-id", firstId!);
    for (let i = 0; i < 3; i++) {
      await page.locator("button[data-side-control='next']").click();
    }
    await expect(page).toHaveURL(`/${targetId}`);

    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(target).toBeInViewport();
    await expect(gallery.locator("[data-index='0']")).not.toBeInViewport();
  });

  test("filters the gallery from a tag chip", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");
    const unfilteredCards = page.locator("[data-index]:has(a img[src^='/thumb/'])");
    await expect(unfilteredCards.first()).toBeVisible();
    await expect.poll(() => unfilteredCards.evaluateAll((cards, tag) => cards.some(card =>
      !Array.from(card.querySelectorAll("button")).some(button => button.textContent?.trim() === tag),
    ), seededImage.filterTag)).toBe(true);

    await page.goto(`/${seededImage.id}`);
    await page.getByRole("button", { name: seededImage.filterTag }).evaluate((button) => {
      (button as HTMLButtonElement).click();
    });

    await expect(page).toHaveURL(/\/$/);
    const filteredCards = page.locator("[data-index]:has(a img[src^='/thumb/'])");
    await expect(filteredCards.first()).toBeVisible();
    await expect.poll(() => filteredCards.evaluateAll((cards, tag) => cards.length > 0 && cards.every(card =>
      Array.from(card.querySelectorAll("button")).some(button => button.textContent?.trim() === tag),
    ), seededImage.filterTag)).toBe(true);
  });
});
