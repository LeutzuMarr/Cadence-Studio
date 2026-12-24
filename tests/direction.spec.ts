import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { unzipSync, strFromU8 } from "fflate";

test("Range direction, multilingual intent, reversible frame proofs, curves and actual WebM", async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(20000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => btn(name).click({ timeout: 60000 });
  const shots = page.locator(".strip button"),
    input = page.getByLabel("Edit command");
  const save = async () => {
    await click("Chasing Light");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click("Save edit plan"),
    ]);
    const plan = JSON.parse(await readFile(await download.path(), "utf8"));
    await click("Done");
    return plan;
  };
  const propose = async (q: string) => {
    await input.fill(q);
    await click("Apply");
    await page
      .locator(".review,.proposal [role=alert]")
      .first()
      .waitFor({ timeout: 85000 });
  };
  const axe = async () => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
      [],
    );
  };
  const proof = page.getByLabel("Proposed shot frame");
  const snapshot = () =>
    proof.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.5));
  await page.goto("/");
  await click("Try the demo");
  await click("Copilot");
  const base = await save();
  await shots.nth(1).click();
  await shots.nth(3).click({ modifiers: ["Shift"] });
  await expect(page.locator(".strip [aria-pressed=true]")).toHaveCount(3);
  const playhead = page.getByLabel("Seek film"),
    start = await playhead.inputValue();
  await propose(
    "Panoramica a sinistra e saturazione 120%; Temperatura -30; Tint +15",
  );
  await expect(page.locator(".review")).toContainText("Shots 2–4");
  await expect(proof).toBeVisible();
  const after = await snapshot();
  await page.screenshot({ path: "/tmp/shot-direction.png" });
  await click("Before");
  await expect.poll(snapshot).not.toEqual(after);
  await click("After");
  await expect.poll(snapshot).toEqual(after);
  await click("Next preview shot");
  await expect(page.locator(".proof")).toContainText("Shot 03");
  await page.getByLabel("Scrub proposed shot").press("End");
  await expect(playhead).toHaveValue(start);
  await expect(page.locator(".motionTag")).toHaveCount(0);
  await axe();
  for (const width of [820, 375]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Confirm edit");
  await expect(page.locator(".motionTag")).toHaveCount(3);
  const edited = await save();
  for (let i = 0; i < base.shots.length; i++) {
    if (i < 1 || i > 3) {
      expect(edited.shots[i]).toEqual(base.shots[i]);
      continue;
    }
    expect(edited.shots[i].framing.curve).toEqual([0, 1]);
    expect(edited.shots[i].tone).toMatchObject({
      saturation: 120,
      temperature: -30,
      tint: 15,
    });
  }
  await click("Undo");
  expect((await save()).shots).toEqual(base.shots);
  await click("Redo");
  await click("Shot");
  await shots.nth(1).click();
  await click("Copy");
  await shots.nth(4).click();
  await click("Select range");
  await shots.nth(5).focus();
  await page.keyboard.press("Enter");
  await click("Paste color");
  const pasted = await save();
  expect(pasted.shots[4].tone).toEqual(edited.shots[1].tone);
  expect(pasted.shots[5].framing).toBeUndefined();
  await shots.nth(4).click();
  await shots.nth(5).press("Shift+Enter");
  await click("Lock range");
  await click("Copilot");
  await propose("Luminează cadrele 3 și 5");
  await expect(page.getByRole("alert")).toContainText("Unlock Shot 5");
  await expect(btn("Confirm edit")).toHaveCount(0);
  expect((await save()).shots[2]).toEqual(edited.shots[2]);
  await propose("Tilt up on shots 4–999");
  await expect(page.getByRole("alert")).toContainText("Choose shots");
  await propose("move the camera gently to the right on shot 1");
  await expect(page.locator(".review")).toContainText("MiniLM");
  await expect(page.locator(".review")).toContainText("Pan right");
  await click("Discard");
  await propose(
    "Panoramează spre dreapta pe cadrul 1; Expunere +0,25; Temperatură +35",
  );
  await click("Confirm edit");
  await click("Shot");
  await expect(page.getByLabel("Motion curve")).toHaveValue("Smooth");
  await page.getByLabel("Motion curve").selectOption("Ease in");
  await click("Reverse");
  await expect(page.getByLabel("Motion curve")).toHaveValue("Ease out");
  await page.getByLabel("Scrub camera motion").press("Home");
  await page
    .locator(".motionPanel")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: "/tmp/shot-curve.png" });
  await axe();
  const film = await save();
  await click("Chasing Light");
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "motion.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...film,
        duration: film.shots[0].end,
        shots: [film.shots[0]],
        voice: false,
        sfx: false,
        words: [],
        showTitle: false,
      }),
    ),
  });
  await expect(shots).toHaveCount(1);
  await click("Shot");
  await expect(page.getByLabel("Shot temperature")).toHaveValue("35");
  await expect(page.getByLabel("Motion curve")).toHaveValue("Ease out");
  const motion = page.getByLabel("Scrub camera motion");
  for (const pos of [250, 500, 750]) {
    await motion.evaluate((el: HTMLInputElement, v) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, String(v));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, pos);
    await expect
      .poll(async () => Number(await playhead.inputValue()))
      .toBeCloseTo((film.shots[0].end * pos) / 1000, 1);
    await page.waitForTimeout(300);
    const sample = await page
      .getByLabel("Film preview")
      .evaluate(
        (c: HTMLCanvasElement) => c.toDataURL("image/png").split(",")[1],
      );
    await writeFile(
      "/tmp/motion-" + pos + ".png",
      Buffer.from(sample, "base64"),
    );
  }
  await click("Cadence Link");
  const [link] = await Promise.all([
    page.waitForEvent("download"),
    click("Download editor package"),
  ]);
  await link.saveAs("/tmp/motion-link.zip");
  const zip = unzipSync(new Uint8Array(await readFile(await link.path())));
  const attrs = JSON.parse(strFromU8(zip["shot-attributes.json"]));
  expect(attrs.shots[0].framing).toEqual(film.shots[0].framing);
  expect(attrs.shots[0].tone).toEqual(film.shots[0].tone);
  await click("Close");
  await click("Export");
  const [render] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    click("Render video"),
  ]);
  await render.saveAs("/tmp/motion.webm");
  expect((await readFile(await render.path())).length).toBeGreaterThan(30000);
  expect(errors).toEqual([]);
});
