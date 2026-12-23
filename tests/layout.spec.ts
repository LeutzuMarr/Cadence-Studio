import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("Landing and import dialog fit screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/front" + page.viewportSize()!.width + ".png",
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "New project" })).toBeFocused();
});
test("Real-media demo, lock, recut, command, package, captions, recording", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "Desktop");
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (n: string) => btn(n).click({ timeout: 15000 });
  const download = async (n: string, path: string) => {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 200000 }),
      click(n),
    ]);
    await dl.saveAs("/tmp/" + path);
    console.log("saved", path);
  };
  await page.goto("/");
  await click("Try the demo");
  await expect(btn("Director")).toBeVisible({ timeout: 70000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "/tmp/studio.png" });
  expect(
    await page.getByText("120 BPM", { exact: true }).count(),
  ).toBeGreaterThan(0);
  const violations = (
    await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
  ).violations;
  console.log(
    "axe",
    JSON.stringify(
      violations.map((x) => [x.id, x.nodes.slice(0, 3).map((n) => n.target)]),
    ),
  );
  const shots = page.locator(".strip button");
  const count = await shots.count();
  await click("Lock");
  await click("Energetic");
  expect(await shots.count()).toBeGreaterThan(count);
  await expect(btn("Unlock")).toBeVisible();
  await click("Undo");
  await click("Unlock");
  await click("Copilot");
  await click("Cut 4 seconds");
  await expect(page.getByText(/Rebuilt the edit/)).toBeVisible();
  await click("Undo");
  await click("Redo");
  await click("Sound");
  await page.getByLabel("Include voice").check();
  await click("Captions");
  await click("Time script to beats");
  await expect(page.locator(".wordline span").first()).toBeVisible({
    timeout: 15000,
  });
  await page.getByLabel("Frame format").selectOption("9:16");
  await expect(page.locator("canvas")).toHaveAttribute("width", "720");
  await page.getByLabel("Frame format").selectOption("16:9");
  await click("Cadence Link");
  await download("Download editor package", "link.zip");
  await click("Close");
  await click("Export");
  await download("Edit plan", "plan.json");
  await download("Render video", "film.webm");
  console.log("errors", errors);
  expect(errors).toEqual([]);
  expect(violations.map((v) => v.id)).toEqual([]);
});
test("Picker imports video, music and reference", async ({ page }, info) => {
  test.skip(info.project.name !== "Desktop");
  test.setTimeout(110000);
  await page.goto("/");
  await page.getByText("New project").click();
  const files = page.locator("input[type=file]");
  await files
    .nth(0)
    .setInputFiles([
      "public/demo/01.webm",
      "public/demo/02.webm",
      "public/demo/03.webm",
    ]);
  await files.nth(1).setInputFiles("public/demo/Dawn.wav");
  await files.nth(2).setInputFiles("public/demo/poster.jpg");
  await page.getByText("Create first cut").click();
  await expect(page.getByText("Reference", { exact: true })).toBeVisible({
    timeout: 65000,
  });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(
    await page.locator(".transport span").first().textContent(),
  ).not.toContain("00:00.00");
});
test("Restore and all three rendered formats", async ({ page }, info) => {
  test.skip(info.project.name !== "Desktop");
  test.setTimeout(180000);
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 65000 });
  await click("Try the demo");
  await click("Chasing Light");
  await page
    .getByRole("slider", { name: "Film length in seconds" })
    .press("Home");
  await expect(
    page.getByRole("slider", { name: "Film length in seconds" }),
  ).toHaveValue("2");
  await page.getByLabel("Film title").fill("Three formats");
  const [plan] = await Promise.all([
    page.waitForEvent("download"),
    click("Save edit plan"),
  ]);
  await plan.saveAs("/tmp/restore.json");
  await page.getByLabel("Film title").fill("Unsaved");
  await page
    .locator('input[accept=".json"]')
    .setInputFiles("/tmp/restore.json");
  await expect(
    page.getByRole("button", { name: "Three formats" }),
  ).toBeVisible();
  await click("Export");
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    click("Render all three formats"),
  ]);
  await dl.saveAs("/tmp/formats.zip");
});
test("Ordered assembly preserves source order and disables opening overlay", async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.goto("/");
  await page.getByText("New project").click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(["public/demo/03.webm", "public/demo/01.webm"]);
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles("public/demo/Dawn.wav");
  await page.getByLabel("Keep clip order").check();
  await page.getByText("Assemble sequence").click();
  await expect(page.locator(".strip button")).toHaveCount(2, {
    timeout: 70000,
  });
  await expect(page.locator(".why p")).toContainText("03.webm");
  await page.getByRole("button", { name: "Shot 02" }).click();
  await expect(page.locator(".why p")).toContainText("01.webm");
  await page.getByText("My sequence").click();
  await expect(page.getByLabel("Show title at opening")).not.toBeChecked();
});
