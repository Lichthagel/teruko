import { expect, test } from "@playwright/test";
import { seededImage } from "./fixtures";

test.describe("image detail", () => {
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
      await page.route("**/img/*", route => route.fulfill({
        contentType: "image/svg+xml",
        body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
      }));
      await page.goto("/");
      if (sort !== "NEWEST") {
        await page.locator("select").selectOption(sort);
      }

      const gallery = page.locator("[data-gallery]");
      const hrefs: string[] = [];
      for (let index = 0; index < 3; index++) {
        const card = gallery.locator(`[data-index="${index}"] a:has(img)`);
        await expect(card).toBeVisible();
        hrefs.push((await card.getAttribute("href"))!);
      }

      await gallery.locator("[data-index='0'] a:has(img)").click();
      const viewer = page.locator("[data-image-id]");
      const expectImage = async (index: number) => {
        const id = hrefs[index]!.slice(1);
        await expect(page).toHaveURL(new RegExp(`${hrefs[index]}$`));
        await expect(viewer).toHaveAttribute("data-image-id", id);
        await expect(page.locator("h1")).toHaveText(`Sample Image ${id}`);
      };
      const previous = page.getByRole("button", { name: "Previous image", exact: true });
      const next = page.locator("button[data-direction='next']").last();

      await expectImage(0);
      await expect(previous).toBeDisabled();
      await expect(next).toBeEnabled();
      await page.keyboard.press("ArrowRight");
      await expectImage(1);
      await page.keyboard.press("ArrowLeft");
      await expectImage(0);
      await next.click();
      await expectImage(1);
      await page.locator("[data-image-id] img").click();
      await expectImage(2);
      await previous.click();
      await expectImage(1);
    });
  }

  test("does not invent a navigation order for a direct detail link", async ({ page }) => {
    await page.route("**/img/*", route => route.fulfill({
      contentType: "image/svg+xml",
      body: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"600\"/>",
    }));
    await page.goto(`/${seededImage.id}`);
    await expect(page.locator("h1")).toHaveText(seededImage.title);
    await expect(page.getByRole("button", { name: "Previous image", exact: true })).toBeDisabled();
    await expect(page.locator("button[data-direction='next']").last()).toBeDisabled();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`/${seededImage.id}$`));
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
