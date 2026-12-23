import { test, expect } from "@playwright/test";
test("Local semantic edits, caption correction and recovery", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "Desktop");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  page.on("response", (r) => {
    if (r.status() >= 400 || r.url().includes("models/"))
      console.log(r.url().slice(0, 140), r.status());
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 70000 });
  await page.goto("/");
  await click("Try the demo");
  await click("Copilot");
  const input = page.getByLabel("Edit command");
  await input.fill("give the shots room to breathe and soften the transitions");
  await click("Apply");
  await page
    .locator(".review,[role=alert]")
    .first()
    .waitFor({ timeout: 80000 });
  console.log(await page.locator(".proposal").innerText());
  await expect(page.locator(".review")).toContainText("MiniLM");
  await click("Confirm edit");
  await click("Style");
  await expect(page.getByRole("combobox", { name: "Transition" })).toHaveValue(
    "fade",
  );
  await click("Copilot");
  await input.fill("turn the song down and make the footage warmer");
  await click("Apply");
  await click("Confirm edit");
  await click("Captions");
  await click("Time script to beats");
  await page.getByLabel("Caption word").fill("Drift");
  await click("Save word");
  await expect(page.locator(".wordline span").first()).toHaveText("Drift");
  await click("Chasing Light");
  await page.getByLabel("Autosave plan").check();
  await click("Done");
  await page.reload();
  await click("Try the demo");
  await click("Restore draft");
  await expect(page.locator(".wordline span").first()).toHaveText("Drift");
  expect(errors).toEqual([]);
});
test("Manual split preserves footage and lock. Later retains draft.", async ({
  page,
}) => {
  test.setTimeout(80000);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 40000 });
  await page.goto("/");
  await click("Try the demo");
  await click("Director");
  const shots = page.locator(".strip button");
  const count = await shots.count();
  await click("Lock");
  await expect(
    page.getByRole("button", { name: "Split", exact: true }),
  ).toBeDisabled();
  await click("Unlock");
  for (
    let i = 0;
    i < count &&
    (await page
      .getByRole("button", { name: "Split", exact: true })
      .isDisabled());
    i++
  )
    await click("Next shot");
  await click("Split");
  await expect(shots).toHaveCount(count + 1);
  await click("Undo");
  await expect(shots).toHaveCount(count);
  await click("Redo");
  await expect(shots).toHaveCount(count + 1);
  await click("Chasing Light");
  await page.getByLabel("Autosave plan").check();
  await click("Done");
  await page.reload();
  await click("Try the demo");
  await click("Later");
  await click("Chasing Light");
  await click("Restore draft");
  await expect(shots).toHaveCount(count + 1);
});

test("Import cancellation preserves current data and reports a bad clip", async ({
  page,
}) => {
  test.setTimeout(120000);
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("Try the demo").click();
  await expect(btn("Chasing Light")).toBeVisible({ timeout: 70000 });
  const count = await page.locator(".strip button").count();
  await btn("New project").click();
  const files = page.getByLabel("Add clips", { exact: true });
  await files.setInputFiles([
    "public/demo/01.webm",
    "public/demo/02.webm",
    "public/demo/03.webm",
  ]);
  await page
    .getByLabel("Add song", { exact: true })
    .setInputFiles("public/demo/Dawn.wav");
  await btn("Create first cut").click();
  await btn("Cancel import").click();
  await expect(page.getByText(/Import cancelled/)).toBeVisible({
    timeout: 40000,
  });
  await expect(page.locator(".strip button")).toHaveCount(count);
  await files.setInputFiles({
    name: "broken.webm",
    mimeType: "video/webm",
    buffer: Buffer.from("not video"),
  });
  await btn("Create first cut").click();
  await expect(page.getByText(/Couldn't read broken.webm/)).toBeVisible({
    timeout: 65000,
  });
  await expect(page.locator(".strip button")).toHaveCount(count);
});
