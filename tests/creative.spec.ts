import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
test("Local foreground inference, creative direction, grading scopes and masked export", async ({
  page,
}) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => btn(name).click({ timeout: 60000 });
  const command = async (q: string) => {
    await page.getByLabel("Edit command").fill(q);
    await click("Apply");
    await page
      .locator(".proposal .review,.proposal [role=alert]")
      .first()
      .waitFor({ timeout: 120000 });
  };
  const snapshot = () =>
    page
      .locator("canvas")
      .evaluate((c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.65));
  const axe = async () => {
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      r.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
  };
  await page.goto("/");
  await click("Try the demo");
  await click("Copilot");
  await command("Erase the logo");
  await expect(page.getByRole("alert")).toContainText("isn't available");
  await command("Maschează subiectul și zoom in lent; Ton cald");
  await expect(page.locator(".review")).toContainText("AI samples");
  await expect(page.locator(".review")).toContainText("Amber");
  await click("Confirm edit");
  await expect(page.locator(".maskTag")).toHaveCount(1);
  await click("Undo");
  await expect(page.locator(".maskTag")).toHaveCount(0);
  await click("Redo");
  await command("make the whole video clean balanced and cinematic");
  await expect(page.locator(".review")).toContainText("Match exposure");
  await expect(page.locator(".review")).toContainText("MiniLM");
  await click("Confirm edit");
  await click("Shot");
  await expect(page.getByLabel("Mask effect")).toHaveValue("blur");
  await axe();
  await page.screenshot({ path: "/tmp/subject-panel.png" });
  await page.getByLabel("Mask effect").selectOption("matte");
  await click("Subject");
  await expect
    .poll(() =>
      page.locator("canvas").evaluate((c: HTMLCanvasElement) => {
        const g = c.getContext("2d")!,
          d = g.getImageData(0, 0, c.width, c.height).data;
        let dark = 0,
          light = 0;
        for (let i = 0; i < d.length; i += 160) {
          if (d[i] !== d[i + 1]) return false;
          if (d[i] < 30) dark++;
          if (d[i] > 225) light++;
        }
        return dark > 500 && light > 200;
      }),
    )
    .toBe(true);
  await click("Background");
  await page.getByLabel("Mask effect").selectOption("mono");
  await page.getByLabel("Feather").press("ArrowRight");
  await click("Style");
  await click("Color grading");
  await page.getByLabel("Video scope").selectOption("rgb");
  await expect(page.locator(".grading svg path")).toHaveCount(6);
  await click("Grab still");
  await expect(page.getByAltText("Pinned reference frame")).toBeVisible();
  await click("Clear still");
  await page.getByLabel("Compare", { exact: true }).check();
  await page.getByLabel("Before and after divider").press("ArrowLeft");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "/tmp/grade-panel.png" });
  await axe();
  await page.getByLabel("Compare", { exact: true }).uncheck();
  await click("Coastal");
  await page.waitForTimeout(300);
  const before = await snapshot();
  await page
    .getByRole("slider", { name: "Temperature", exact: true })
    .press("End");
  await expect.poll(snapshot).not.toEqual(before);
  await page
    .getByRole("slider", { name: "Temperature", exact: true })
    .press("ArrowLeft");
  await click("Undo");
  await expect(
    page.getByRole("slider", { name: "Temperature", exact: true }),
  ).toHaveValue("-23");
  await click("Chasing Light");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    click("Save edit plan"),
  ]);
  const plan = JSON.parse(await readFile(await dl.path(), "utf8"));
  expect(plan.shots[0].mask.frames.length).toBeGreaterThan(2);
  expect(plan.shots[0].framing.end.zoom).toBe(1.16);
  expect(plan.grade.temperature).toBe(-23);
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "mask.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...plan,
        duration: plan.shots[0].end,
        shots: [plan.shots[0]],
        voice: false,
        sfx: false,
        words: [],
        showTitle: false,
      }),
    ),
  });
  await expect(page.locator(".strip button")).toHaveCount(1);
  await page.locator(".strip button").first().click();
  await page.waitForTimeout(500);
  const preview = await page
    .locator("canvas")
    .evaluate((c: HTMLCanvasElement) =>
      Array.from(
        c
          .getContext("2d")!
          .getImageData(0, 0, c.width, c.height)
          .data.filter((_, i) => i % 128 === 0),
      ),
    );
  await writeFile("/tmp/mask-preview.bin", Buffer.from(preview));
  await click("Cadence Link");
  const [zip] = await Promise.all([
    page.waitForEvent("download"),
    click("Download editor package"),
  ]);
  await zip.saveAs("/tmp/mask-link.zip");
  await click("Close");
  await click("Export");
  const [film] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    click("Render video"),
  ]);
  await film.saveAs("/tmp/masked.webm");
  expect((await readFile(await film.path())).length).toBeGreaterThan(30000);
  expect(errors).toEqual([]);
});
