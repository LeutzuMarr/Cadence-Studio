import { test, expect } from "@playwright/test";

test("Landing reel uses real footage and respects reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const video = page.locator("video.footage");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(video).toHaveAttribute("src", "/demo/coast.webm");
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("muted", true);
  await expect(page.locator(".stripPreview img")).toHaveCount(6);
  await button("Play preview").click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.1);
  await button("Unmute preview").click();
  await expect(video).toHaveJSProperty("muted", false);
  await button("Mute preview").click();
  await button("Pause preview").click();
  const scrub = page.getByRole("slider", { name: "Seek preview" });
  await scrub.press("Home");
  await scrub.press("ArrowRight");
  await expect(scrub).toHaveValue("0.1");
  await button("Play preview").click();
  await button("Expand preview").click();
  await expect(video).toHaveJSProperty("paused", true);
  await expect(page.locator(".shotfilm")).toHaveJSProperty("videoWidth", 1280);
  await page.keyboard.press("Escape");
  await expect(button("Expand preview")).toBeFocused();
  await expect(video).toHaveJSProperty("paused", false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(video).toHaveJSProperty("paused", false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(video).toHaveJSProperty("paused", true);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator(".stripPreview")).toBeInViewport({ ratio: 1 });
});
test("Coast and classic demo sources stay distinct", async ({ page }) => {
  test.setTimeout(150000);
  for (const [url, first] of [
    ["/", "coast-01.webm"],
    ["/?demo=classic", "01.webm"],
  ]) {
    await page.goto(url);
    await page.getByRole("button", { name: "Try the demo" }).click();
    await expect(
      page.getByRole("button", { name: "Director", exact: true }),
    ).toBeVisible({ timeout: 65000 });
    await expect(page.locator(".bin")).toContainText(first);
    if (url !== "/")
      await expect(page.locator(".bin")).not.toContainText("coast-");
  }
});
