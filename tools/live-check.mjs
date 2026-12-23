import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("requestfailed", (r) =>
    console.log(r.url().slice(0, 100), r.failure()?.errorText),
  );
  const res = await p.goto("https://cadence-studio-dc.vercel.app", {
    timeout: 45000,
  });
  console.log(res.status(), await p.title());
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).click({ timeout: 60000 });
  await click("Try the demo");
  await p.locator(".strip button").first().waitFor({ timeout: 90000 });
  console.log(
    "Shots",
    await p.locator(".strip button").count(),
    await p.locator(".beat").innerText(),
  );
  await click("Play");
  await p.waitForTimeout(1400);
  await click("Pause");
  console.log(await p.locator(".transport").innerText());
  await click("Copilot");
  await click("Cut 4 seconds");
  console.log(await p.locator(".inspector .why").innerText({ timeout: 8000 }));
} finally {
  await b.close();
}
