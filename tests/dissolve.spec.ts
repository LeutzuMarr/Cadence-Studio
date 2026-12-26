import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test("Cut preview and clean frame dissolves at a same-source edit", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("Try the demo").click();
  await btn("Director").click({ timeout: 60000 });
  const save = async () => {
    await btn("Chasing Light").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      btn("Save edit plan").click(),
    ]);
    const result = JSON.parse(await readFile(await download.path(), "utf8"));
    await btn("Done").click();
    return result;
  };
  const base = await save();
  const plan = {
    ...base,
    duration: 3,
    voice: false,
    sfx: false,
    showTitle: false,
    words: [{ text: "OUTGOING CAPTION", start: 0.65, end: 1 }],
    style: {
      ...base.style,
      strength: 0,
      transition: "fade",
      placement: "bottom",
    },
    shots: [0, 1, 2].map((i) => ({
      ...base.shots[i],
      start: i,
      end: i + 1,
      clipId: base.clips[i === 2 ? 2 : 0].id,
      offset: i === 1 ? 4 : 0,
      locked: i === 0,
      tone: { exposure: i === 1 ? -1 : 0, saturation: 100 },
    })),
  };
  await btn("Chasing Light").click();
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "dissolve.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(plan)),
  });
  await expect(page.locator(".strip button")).toHaveCount(3);
  const seek = page.getByLabel("Seek film");
  const jump = async (value: number) => {
    await seek.evaluate((el: HTMLInputElement, v) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, String(v));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    await expect(seek).toHaveValue(String(value));
  };
  // Independent browser decoder, last outgoing sample on the 24 fps output clock.
  const reference = await page.evaluate(async (name: string) => {
    const video = document.createElement("video");
    video.muted = true;
    video.src = "/demo/" + name;
    await new Promise<void>((ok, fail) => {
      video.onloadeddata = () => ok();
      video.onerror = fail;
    });
    await new Promise<void>((ok, fail) => {
      video.onseeked = () => ok();
      video.onerror = fail;
      video.currentTime = 23 / 24;
    });
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  }, plan.clips[0].name);
  await jump(1);
  const preview = page.getByLabel("Film preview");
  const matches = () =>
    preview.evaluate(
      (c: HTMLCanvasElement, url) => c.toDataURL("image/jpeg", 0.7) === url,
      reference,
    );
  await expect.poll(matches).toBe(true);
  // Review the preceding boundary from a locked pair. The playhead must
  // return to the original time, including on an explicit keyboard stop.
  const before = await save();
  await page.locator(".cutTiming summary").click();
  await page.getByLabel("Cut boundary").selectOption("in");
  await expect(btn("Earlier")).toBeDisabled();
  await expect(btn("Later")).toBeDisabled();
  await expect(page.locator("#cut-span")).toContainText("0.00–2.00s");
  await btn("Loop selected shot").click();
  await btn("Preview cut").press("Enter");
  await expect(btn("Stop preview")).toBeVisible();
  await expect
    .poll(async () => Number(await seek.inputValue()))
    .toBeLessThan(1);
  await page.keyboard.press("Escape");
  await expect(seek).toHaveValue("1");
  await expect(btn("Preview cut")).toBeFocused();
  await expect.poll(matches).toBe(true);
  await btn("Preview cut").press("Enter");
  await expect(btn("Stop preview")).toBeVisible();
  await expect
    .poll(async () => Number(await seek.inputValue()))
    .toBeGreaterThan(1.1);
  await expect(btn("Preview cut")).toBeEnabled();
  await expect(seek).toHaveValue("1");
  await expect(btn("Loop selected shot")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await save()).toEqual(before);
  await btn("Loop selected shot").click();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  for (const width of [375, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page
        .locator(".cutTiming")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await btn("Shot 02").click();
  await expect(seek).toHaveValue("1.24");
  await expect.poll(matches).toBe(false);
  await jump(1);
  await expect.poll(matches).toBe(true);
  await btn("Export").click();
  const [film] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    btn("Render video").click(),
  ]);
  await film.saveAs("/tmp/cadence-dissolve.webm");
  // Check the former caption region independently, so a ghost caption
  // cannot hide within the much larger unchanged background.
  const picker = await page.evaluateHandle(() => {
    const input = document.createElement("input");
    input.type = "file";
    return input;
  });
  await picker.asElement()!.setInputFiles(await film.path());
  const error = await picker.evaluate(async (input, url) => {
    const v = document.createElement("video");
    v.muted = true;
    v.src = URL.createObjectURL(input.files![0]);
    await new Promise<void>((ok, fail) => {
      v.onloadeddata = () => ok();
      v.onerror = fail;
    });
    await new Promise<void>((ok, fail) => {
      v.onseeked = () => ok();
      v.onerror = fail;
      v.currentTime = 1.01;
    });
    const still = new Image();
    still.src = url;
    await still.decode();
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    const g = c.getContext("2d")!;
    const sample = (item: CanvasImageSource) => {
      g.drawImage(item, 0, 0);
      return g.getImageData(440, 565, 400, 52).data;
    };
    const a = sample(still),
      b = sample(v);
    URL.revokeObjectURL(v.src);
    return a.reduce((sum, n, i) => sum + Math.abs(n - b[i]), 0) / a.length;
  }, reference);
  console.log("Cut frame caption region MAE", error);
  expect(error).toBeLessThan(12);
  expect(errors).toEqual([]);
});
