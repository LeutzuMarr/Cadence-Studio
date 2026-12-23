// Production-build recording of the judge path. Use with the demo media.
import { chromium } from "playwright";
import { preview } from "vite";
import { writeFile, mkdir } from "node:fs/promises";
const dir = process.env.MOVIE_DIR || "/tmp/movie";
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { port: 0, host: "127.0.0.1" } });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const size = { width: 1440, height: 810 };
const p = await b.newPage({ viewport: size, recordVideo: { dir, size } });
const clip = p.video();
const start = Date.now(),
  marks = [];
const wait = (n) => p.waitForTimeout(n);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const mark = async (i) => {
  marks[i] = (Date.now() - start) / 1000;
  console.log(i, marks[i]);
  await writeFile(dir + "/marks.json", JSON.stringify(marks));
};
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.evaluate(() => document.fonts.ready);
  await wait(700);
  await mark(1);
  await wait(1650);
  await click("New project");
  await wait(750);
  const files = p.locator("input[type=file]");
  await files
    .nth(0)
    .setInputFiles(
      Array.from({ length: 6 }, (_, i) => "public/demo/0" + (i + 1) + ".webm"),
    );
  await wait(350);
  await files.nth(1).setInputFiles("public/demo/Dawn.wav");
  await wait(1400);
  await mark(2);
  await click("Close");
  await wait(350);
  await click("Try the demo");
  await p.locator(".viewer").waitFor({ timeout: 65000 });
  await mark(3);
  await click("Play");
  await wait(4200);
  await click("Pause");
  await mark(4);
  await wait(450);
  await p.locator(".asset").nth(4).click();
  await wait(2200);
  await p.locator(".samples").evaluate((e) => (e.scrollTop = 100));
  await wait(1700);
  await click("Close");
  await mark(5);
  await wait(550);
  await p.locator('.strip button[title^="Climax"]').click();
  await wait(2800);
  await mark(6);
  await click("Lock");
  await wait(900);
  await click("Energetic");
  await wait(1700);
  await click("Undo");
  await wait(600);
  await click("Unlock");
  await mark(7);
  await click("Copilot");
  await p
    .getByLabel("Edit command")
    .pressSequentially("Cut 4 seconds", { delay: 85 });
  await wait(300);
  await click("Apply");
  await wait(1500);
  await click("Undo");
  await wait(650);
  await mark(8);
  await click("Style");
  await wait(700);
  await p
    .locator('input[accept="image/*,video/*"]')
    .setInputFiles("public/demo/2.jpg");
  await wait(1300);
  await click("See original");
  await wait(900);
  await click("Show grade");
  await wait(900);
  await mark(9);
  await click("Undo");
  await click("Shot 01");
  await click("Sound");
  await p.getByLabel("Include voice").check();
  await wait(1000);
  await click("Captions");
  await click("Time script to beats");
  await p.locator(".wordline").waitFor();
  await click("Play");
  await wait(3400);
  await click("Pause");
  await mark(10);
  await p.getByLabel("Frame format").selectOption("9:16");
  await wait(800);
  await click("Play");
  await wait(3200);
  await click("Pause");
  await p.getByLabel("Frame format").selectOption("16:9");
  await mark(11);
  await click("Cadence Link");
  await wait(1700);
  const [d] = await Promise.all([
    p.waitForEvent("download"),
    click("Download editor package"),
  ]);
  await d.saveAs(dir + "/recorded.zip");
  await wait(1200);
  await click("Close");
  await mark(12);
  await click("Export");
  await wait(1450);
  await click("Render video");
  await wait(3500);
  await mark(13);
} finally {
  await p.close();
  await clip.saveAs(dir + "/screen.webm");
  await b.close();
  server.httpServer.close();
}
