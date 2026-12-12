import { expect, test } from "@playwright/test";
import { seededImage } from "./fixtures";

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
      for (const [width, height, fittedWidth, fittedHeight] of [
        [1000, 1400, 800, 1200],
        [1000, 900, 600, 900],
        [414, 846, 414, 621],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(image).toHaveCSS("width", `${fittedWidth}px`);
        await expect(image).toHaveCSS("height", `${fittedHeight}px`);
        await expect(image.locator("..")).toHaveCSS("height", `${fittedHeight}px`);
      }
    }
    finally {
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

  test("filters the gallery from a tag chip", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("web-nuxt-"), "Nuxt production SPA gallery hydration is currently unavailable");
    await page.goto("/");
    const unfilteredCards = page.locator("[data-index]:has(a img[src^='/img/'])");
    await expect(unfilteredCards.first()).toBeVisible();
    await expect.poll(() => unfilteredCards.evaluateAll((cards, tag) => cards.some(card =>
      !Array.from(card.querySelectorAll("button")).some(button => button.textContent?.trim() === tag),
    ), seededImage.filterTag)).toBe(true);

    await page.goto(`/${seededImage.id}`);
    await page.getByRole("button", { name: seededImage.filterTag }).evaluate((button) => {
      (button as HTMLButtonElement).click();
    });

    await expect(page).toHaveURL(/\/$/);
    const filteredCards = page.locator("[data-index]:has(a img[src^='/img/'])");
    await expect(filteredCards.first()).toBeVisible();
    await expect.poll(() => filteredCards.evaluateAll((cards, tag) => cards.length > 0 && cards.every(card =>
      Array.from(card.querySelectorAll("button")).some(button => button.textContent?.trim() === tag),
    ), seededImage.filterTag)).toBe(true);
  });
});
