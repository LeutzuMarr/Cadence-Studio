import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile, writeFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
test("Shot tools: drag, ripple, keyframes, actual canvas, lock, recovery, loop and Link", async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => btn(name).click({ timeout: 45000 });
  const shots = page.locator(".strip button");
  const savePlan = async () => {
    await click("Chasing Light");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click("Save edit plan"),
    ]);
    const plan = JSON.parse(await readFile(await download.path(), "utf8"));
    await click("Done");
    return plan;
  };
  await page.goto("/");
  await click("Try the demo");
  await click("Shot");
  await shots.first().click();
  const count = await shots.count();
  const initial = await savePlan();
  await click("Later");
  await expect(page.locator(".shotHeading h2")).toHaveText("Shot 02");
  const reordered = await savePlan();
  expect(reordered.shots[1].id).toBe(initial.shots[0].id);
  expect(reordered.duration).toBe(initial.duration);
  await click("Undo");
  await shots.first().dragTo(shots.nth(2));
  await expect(page.locator(".shotHeading h2")).toHaveText("Shot 03");
  expect((await savePlan()).shots[2].id).toBe(initial.shots[0].id);
  await click("Undo");
  await shots.first().click();
  await click("Ripple delete");
  await expect(shots).toHaveCount(count - 1);
  const shortened = await savePlan();
  expect(shortened.duration).toBeCloseTo(
    initial.duration - initial.shots[0].end,
    6,
  );
  if (await btn("Duplicate").isDisabled()) {
    const at = shortened.shots.findIndex(
      (s: any) => s.end - s.start <= initial.shots[0].end + 0.001,
    );
    expect(at).toBeGreaterThanOrEqual(0);
    await shots.nth(at).click();
  }
  await click("Duplicate");
  await expect(shots).toHaveCount(count);
  await click("Undo");
  await click("Undo");
  await shots.first().click();
  await click("Director");
  await click("Lock");
  await click("Shot");
  await expect(page.getByLabel("Reframe mode")).toBeDisabled();
  await expect(btn("Ripple delete")).toBeDisabled();
  await click("Director");
  await click("Unlock");
  await click("Shot");
  await page.getByLabel("Frame format").selectOption("9:16");
  await page.getByLabel("Reframe mode").selectOption("manual");
  const snapshot = () =>
    page
      .locator("canvas")
      .evaluate((c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.55));
  await page.waitForTimeout(300);
  await page.locator(".inspector").evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.screenshot({ path: "/tmp/cadence-shot-ui.png" });
  const original = await snapshot();
  await page.getByRole("slider", { name: "Zoom", exact: true }).press("End");
  await page
    .getByRole("slider", { name: "Horizontal position", exact: true })
    .press("Home");
  await expect.poll(snapshot).not.toEqual(original);
  await page.getByLabel("Animate framing").check();
  await click("End pose");
  await page
    .getByRole("slider", { name: "End zoom", exact: true })
    .press("Home");
  await page
    .getByRole("slider", { name: "Horizontal position", exact: true })
    .press("End");
  await click("Mirror");
  await page
    .getByRole("slider", { name: "Exposure", exact: true })
    .press("End");
  await page
    .getByRole("slider", { name: "Saturation", exact: true })
    .press("Home");
  await click("Copy");
  await shots.nth(1).click();
  await click("Paste");
  const tuned = await savePlan();
  expect(tuned.shots[0].framing).toEqual({
    mode: "manual",
    start: { zoom: 3, x: 0, y: 0.5 },
    end: { zoom: 1, x: 1, y: 0.5 },
    flip: true,
  });
  expect(tuned.shots[0].tone).toEqual({ exposure: 1, saturation: 0 });
  expect(tuned.shots[1].framing).toEqual(tuned.shots[0].framing);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
  await page.screenshot({ path: "/tmp/cadence-shot-tools.png" });
  for (const width of [820, 375]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.getByLabel("Reframe mode")).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await shots.first().click();
  await click("Loop selected shot");
  await click("Play");
  await page.waitForTimeout((tuned.shots[0].end + 1.3) * 1000);
  await expect(btn("Pause")).toBeVisible();
  expect(+(await page.getByLabel("Seek film").inputValue())).toBeLessThan(
    tuned.shots[0].end + 0.05,
  );
  await click("Pause");
  await click("Play");
  await click("Pause");
  await click("Cadence Link");
  const [link] = await Promise.all([
    page.waitForEvent("download"),
    click("Download editor package"),
  ]);
  const zip = unzipSync(new Uint8Array(await readFile(await link.path())));
  const attrs = JSON.parse(strFromU8(zip["shot-attributes.json"]));
  expect(attrs.shots[0].framing).toEqual(tuned.shots[0].framing);
  await click("Close");
  await click("Chasing Light");
  await page.getByLabel("Autosave plan").check();
  await click("Done");
  await page.reload();
  await click("Try the demo");
  await click("Restore draft");
  await click("Shot");
  await shots.first().click();
  await expect(page.getByLabel("Reframe mode")).toHaveValue("manual");
  await expect(page.getByLabel("Animate framing")).toBeChecked();
  await expect(
    page.getByRole("slider", { name: "Zoom", exact: true }),
  ).toHaveValue("3");
  // Check that the actual encoded frame matches the adjusted browser preview.
  // Use only the first shot so this regression stays inexpensive.
  await click("Chasing Light");
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "adjusted-edit.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...tuned,
        duration: tuned.shots[0].end,
        shots: [tuned.shots[0]],
        words: [],
        voice: false,
        sfx: false,
        showTitle: false,
      }),
    ),
  });
  await expect(shots).toHaveCount(1);
  await shots.first().click();
  await page.waitForTimeout(350);
  const preview = await page
    .locator("canvas")
    .evaluate((source: HTMLCanvasElement) => {
      const c = document.createElement("canvas");
      c.width = c.height = 24;
      const g = c.getContext("2d")!;
      g.drawImage(source, 0, 0, 24, 24);
      return Array.from(g.getImageData(0, 0, 24, 24).data);
    });
  await click("Export");
  const [film] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    click("Render video"),
  ]);
  await film.saveAs("/tmp/cadence-adjusted.webm");
  await writeFile("/tmp/cadence-preview.rgba", Buffer.from(preview));
  const encoded = (await readFile(await film.path())).toString("base64");
  const decoded = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
    const v = document.createElement("video");
    v.muted = true;
    try {
      await new Promise<void>((resolve, reject) => {
        v.onloadeddata = () => resolve();
        v.onerror = () => reject(Error("Cannot decode export"));
        v.src = url;
      });
      v.preload = "auto";
      await new Promise<void>((resolve, reject) => {
        v.onseeked = () => resolve();
        v.onerror = () => reject(Error("Cannot seek export"));
        v.currentTime = 0.001;
      });
      const c = document.createElement("canvas");
      c.width = c.height = 24;
      const g = c.getContext("2d")!;
      g.drawImage(v, 0, 0, 24, 24);
      return {
        width: v.videoWidth,
        height: v.videoHeight,
        pixels: Array.from(g.getImageData(0, 0, 24, 24).data),
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, encoded);
  expect([decoded.width, decoded.height]).toEqual([720, 1280]);
  const meanError =
    decoded.pixels.reduce((sum, x, i) => sum + Math.abs(x - preview[i]), 0) /
    preview.length;
  console.log(
    "Frame parity",
    meanError,
    "preview rgba",
    preview.slice(0, 12),
    "decoded rgba",
    decoded.pixels.slice(0, 12),
  );
  expect(meanError).toBeLessThan(12);
  expect(errors).toEqual([]);
});
