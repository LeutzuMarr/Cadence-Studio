import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import AxeBuilder from "@axe-core/playwright";

test("Subtitle boundaries, keyboard sync, recovery, Link and render", async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = (name: string) => button(name).click({ timeout: 50000 });
  const download = async (name: string) => {
    const [d] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      click(name),
    ]);
    return d;
  };
  const save = async () => {
    await click("Chasing Light");
    const plan = JSON.parse(
      await readFile(await (await download("Save edit plan")).path(), "utf8"),
    );
    await click("Done");
    return plan;
  };
  const restore = async (plan: object) => {
    await click("Chasing Light");
    await page
      .locator('input[accept=".json"]')
      .setInputFiles({
        name: "short.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(plan)),
      });
    await click("Captions");
  };
  const upload = (text: string, ext = "srt") =>
    page
      .locator('input[accept=".srt,.vtt"]')
      .setInputFiles({
        name: "sample." + ext,
        mimeType: ext === "srt" ? "application/x-subrip" : "text/vtt",
        buffer: Buffer.from(text),
      });
  await page.goto("/");
  await click("Try the demo");
  await click("Director");
  const base = await save();
  const shot = { ...base.shots[0], offset: 0, start: 0, end: 3, locked: true };
  await restore({
    ...base,
    duration: 3,
    shots: [shot],
    words: [],
    voice: false,
    showTitle: false,
  });
  const track = page.getByRole("region", { name: "Subtitle track" });
  await upload(
    "1\n00:00:00,000 --> 00:00:01,000\nBună ziua\n\n2\n00:00:01,000 --> 00:00:02,000\nAlt cadru",
  );
  await expect(track).toContainText("4 words");
  await expect(button("Shift captions earlier")).toBeDisabled();
  await button("Shift captions later").press("Enter");
  await expect(track).toContainText("0.100s");
  await click("Undo");
  await expect(track).toContainText("0.000s");
  await page.getByLabel("Shift all captions").selectOption({ index: 0 });
  await click("Shift captions later");
  const plan = await save();
  expect(plan.words[0].start).toBeCloseTo(1 / 24, 8);
  expect(plan.shots).toEqual([shot]);
  expect(plan.script).toEqual(base.script);
  await upload("00:00.000 --> 00:01.000\nHi\n\n00:00.900 --> 00:02.000\nBye");
  await expect(page.locator(".toast")).toContainText("overlap");
  expect((await save()).words).toEqual(plan.words);
  await upload("WEBVTT\n\n00:00.000 --> 00:03.000\nSalut", "vtt");
  await expect(track).toContainText("3.000s");
  await expect(button("Shift captions later")).toBeDisabled();
  await restore(plan);
  await button("Edit words ↓").press("Enter");
  await expect(page.getByLabel("Caption word")).toBeFocused();
  expect((await save()).words).toEqual(plan.words);
  for (const width of [375, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await track.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations.map((v) => v.id),
  ).toEqual([]);
  await click("Cadence Link");
  const archive = await download("Download editor package");
  await archive.saveAs("/tmp/subtitles-link.zip");
  const zip = unzipSync(await readFile(await archive.path()));
  expect(strFromU8(zip["captions.vtt"])).toContain(
    "00:00:00.042 --> 00:00:01.042\r\nBună ziua",
  );
  expect(strFromU8(zip["captions-readable.srt"])).toContain(
    "00:00:01,042 --> 00:00:02,042\r\nAlt cadru",
  );
  await click("Close");
  await click("Export");
  await (await download("Render video")).saveAs("/tmp/subtitles.webm");
  expect(errors).toEqual([]);
});
