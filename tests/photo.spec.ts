import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
test("Paste and drop photo color without recutting, then restore and render", async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => btn(name).click({ timeout: 50000 });
  const save = async () => {
    await click("Chasing Light");
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      click("Save edit plan"),
    ]);
    await click("Done");
    return JSON.parse(await readFile(await dl.path(), "utf8"));
  };
  const photo = async (action: string, color: string) =>
    page.evaluate(
      async ({ action, color }) => {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 100;
        const g = c.getContext("2d")!,
          grad = g.createLinearGradient(0, 0, 128, 0);
        grad.addColorStop(0, "#101010");
        grad.addColorStop(0.6, color);
        grad.addColorStop(1, "white");
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 100);
        const bytes = await new Promise<Blob>((r) => c.toBlob((b) => r(b!)));
        const dt = new DataTransfer();
        dt.items.add(new File([bytes], "sample.png", { type: "image/png" }));
        document
          .querySelector(".app")!
          .dispatchEvent(
            action === "paste"
              ? new ClipboardEvent("paste", {
                  clipboardData: dt,
                  bubbles: true,
                })
              : new DragEvent("drop", { dataTransfer: dt, bubbles: true }),
          );
      },
      { action, color },
    );
  await page.goto("/");
  await click("Try the demo");
  await click("Director");
  await click("Lock");
  const base = await save();
  const frame = () =>
    page
      .getByLabel("Film preview")
      .evaluate((c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.6));
  const initial = await frame();
  await photo("paste", "#00aaff");
  const slider = page.getByRole("slider", { name: "Photo mix" });
  await expect(slider).toHaveValue("80");
  await expect.poll(frame).not.toEqual(initial);
  const blue = await save();
  expect(blue.shots).toEqual(base.shots);
  expect(blue.style.photo.colors).toHaveLength(4);
  expect(blue.words).toEqual(base.words);
  await slider.press("Home");
  await expect.poll(frame).toEqual(initial);
  await click("Undo");
  await expect(slider).toHaveValue("80");
  await photo("drop", "#ff4400");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(async () =>
      page
        .locator('[aria-label="Photo color"] .palette span')
        .nth(2)
        .getAttribute("title"),
    )
    .not.toBe(blue.style.photo.colors[2]);
  const warm = await save();
  expect(warm.shots).toEqual(base.shots);
  expect(warm.style.photo).not.toEqual(blue.style.photo);
  await click("Remove photo color");
  await expect(slider).toHaveCount(0);
  await click("Chasing Light");
  await page
    .locator('input[accept=".json"]')
    .setInputFiles({
      name: "grade.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...blue,
          duration: 3,
          shots: [{ ...blue.shots[0], start: 0, end: 3, offset: 0 }],
          words: [],
        }),
      ),
    });
  await click("Style");
  await expect(slider).toHaveValue("80");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations.map((v) => v.id),
  ).toEqual([]);
  await click("Export");
  const [film] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    click("Render video"),
  ]);
  await film.saveAs("/tmp/photo.webm");
  expect(errors).toEqual([]);
});
