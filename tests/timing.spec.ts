import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test("Precision timing preserves source and film clocks and reaches the last frame", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const save = async () => {
    await btn("Chasing Light").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      btn("Save edit plan").click(),
    ]);
    const film = JSON.parse(await readFile(await download.path(), "utf8"));
    await btn("Done").click();
    return film;
  };
  await page.goto("/");
  await btn("Try the demo").click();
  await btn("Shot").click({ timeout: 60000 });
  const base = await save();
  const three = {
    ...base,
    duration: 3,
    showTitle: false,
    voice: false,
    sfx: false,
    words: [],
    style: { ...base.style, strength: 0, transition: "cut" },
    shots: [0, 1, 2].map((i) => ({
      ...base.shots[i],
      start: i,
      end: i + 1,
      clipId: base.clips[i].id,
      offset: i === 2 ? base.clips[i].duration - 1 : 1,
      locked: false,
    })),
  };
  await btn("Chasing Light").click();
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "three.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(three)),
  });
  await expect(page.locator(".strip button")).toHaveCount(3);
  await btn("Shot").click();
  await btn("Shot 01").click();
  await btn("Slide").click();
  await expect(btn("Slide earlier")).toBeDisabled();
  await page.keyboard.press("l");
  await btn("Shot 02").click();
  await btn("Slide").click();
  await expect(btn("Slide later")).toBeDisabled();
  await btn("Undo").click();
  await btn("Slip").click();
  await btn("Slip later").press("Enter");
  const slipped = await save();
  expect(slipped.shots[1].offset).toBeCloseTo(1 + 1 / 24, 8);
  expect(slipped.shots[1].start).toBe(1);
  await btn("Slide").press("Enter");
  await page.getByLabel("Timing step").selectOption("beat");
  await btn("Slide later").press("Enter");
  await expect(btn("Shot 02")).toHaveAttribute("aria-current", "true");
  const moved = await save();
  expect(moved.shots[0].end).toBeCloseTo(1.5, 2);
  expect(moved.shots[1].start).toBe(moved.shots[0].end);
  expect(moved.shots[1].offset).toBe(slipped.shots[1].offset);
  expect(moved.shots[2].start).toBe(moved.shots[1].end);
  expect(moved.shots[2].offset + 3 - moved.shots[2].start).toBeCloseTo(
    three.clips[2].duration,
    8,
  );
  await btn("Undo").click();
  expect((await save()).shots).toEqual(slipped.shots);
  await btn("Redo").click();
  expect((await save()).shots).toEqual(moved.shots);
  await page.locator(".timingPanel").scrollIntoViewIfNeeded();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  for (const width of [375, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page
        .locator(".timingPanel")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  // Seek independently on the same take, bypassing the editor's seek helper.
  await btn("Shot 03").click();
  await page.keyboard.press("End");
  const expected = await page.evaluate(async (name: string) => {
    const v = document.createElement("video");
    v.muted = true;
    await new Promise<void>((ok, fail) => {
      v.onloadeddata = () => ok();
      v.onerror = fail;
      v.src = "/demo/" + name;
    });
    await new Promise<void>((ok, fail) => {
      v.onseeked = () => ok();
      v.onerror = fail;
      v.currentTime = v.duration - 0.001;
    });
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  }, three.clips[2].name);
  await expect
    .poll(() =>
      page
        .getByLabel("Film preview")
        .evaluate(
          (c: HTMLCanvasElement, ref) => c.toDataURL("image/jpeg", 0.7) === ref,
          expected,
        ),
    )
    .toBe(true);
  await btn("Export").click();
  const [video] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    btn("Render video").click(),
  ]);
  await video.saveAs("/tmp/cadence-timing.webm");
  expect((await readFile(await video.path())).length).toBeGreaterThan(30000);
  expect(errors).toEqual([]);
});
