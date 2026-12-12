import { expect, test } from "@playwright/test";
import { seededImage } from "./fixtures";

test.describe("image detail", () => {
  test("fits the viewer to a width-limited portrait image", async ({ page }) => {
    await page.setViewportSize({ width: 414, height: 846 });
    const src = `/img/${seededImage.filename}`;
    await page.route(src, route => route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="828" height="1242"/>`,
    }));
    await page.goto(`/${seededImage.id}`);

    const image = page.locator(`img[src="${src}"]`);
    await expect(image).toHaveCSS("width", "414px");
    await expect(image).toHaveCSS("height", "621px");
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
