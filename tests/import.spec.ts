import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

test("Batch recovery before inference, numeric order and in-place replacement", async ({
  page,
}) => {
  test.setTimeout(100000);
  const errors: string[] = [],
    models: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/vision/")) models.push(r.url());
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("New project").click();
  await expect(
    page.getByRole("button", { name: "Add clips", exact: true }),
  ).toHaveCount(1);
  await expect(page.getByLabel("Add clips", { exact: true })).toBeHidden();
  const bad = (name: string) => ({
    name,
    mimeType: "video/webm",
    buffer: Buffer.from("broken"),
  });
  const longName = "unreadable".repeat(10) + ".webm";
  await page.getByLabel("Add clips", { exact: true }).setInputFiles([
    {
      name: "take10.webm",
      mimeType: "video/webm",
      buffer: readFileSync("public/demo/01.webm"),
    },
    bad("take2.webm"),
    bad(longName),
  ]);
  await page
    .getByLabel("Add song", { exact: true })
    .setInputFiles("public/demo/Dawn.wav");
  await page.getByLabel("Keep clip order").check();
  await btn("Sort by name").click();
  const rows = page.getByRole("listitem");
  await expect(rows.first()).toContainText("take2.webm");
  await btn("Move down take2.webm").press("Enter");
  await expect(rows.nth(1)).toBeFocused();
  await btn("Move up take2.webm").press("Enter");
  await btn("Assemble sequence").click();
  await expect(page.getByRole("alert")).toContainText("2 clips need", {
    timeout: 30000,
  });
  await expect(rows.first()).toBeFocused();
  await expect(btn("Assemble sequence")).toBeDisabled();
  expect(models).toEqual([]);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await btn("Remove " + longName).click();
  await expect(page.getByRole("alert")).toContainText("1 clip needs");
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    btn("Replace take2.webm").click(),
  ]);
  await picker.setFiles("public/demo/03.webm");
  await expect(rows.first()).toContainText("03.webm");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await btn("Assemble sequence").click();
  await expect(page.locator(".strip button")).toHaveCount(2, {
    timeout: 60000,
  });
  await expect(page.locator(".why p")).toContainText("03.webm");
  await btn("Shot 02").click();
  await expect(page.locator(".why p")).toContainText("take10.webm");
  expect(models.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("Cancel while a demo video load is stalled", async ({ page }) => {
  await page.goto("/");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/demo/coast-01.webm", async (route) => {
    await gate;
    await route.abort().catch(() => {});
  });
  const request = page.waitForRequest("**/demo/coast-01.webm");
  try {
    await page.getByRole("button", { name: "Try the demo" }).click();
    await request;
    await page.getByRole("button", { name: "Cancel import" }).click();
    await expect(page.getByText(/Import cancelled/)).toBeVisible({
      timeout: 3000,
    });
    await expect(
      page.getByRole("button", { name: "New project" }),
    ).toBeEnabled();
  } finally {
    release();
  }
});
