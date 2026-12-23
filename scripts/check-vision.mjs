import { chromium } from "playwright";
import { build, preview } from "vite";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const tmp = await mkdtemp(path.join(tmpdir(), "cadence-vision-"));
let b, server;
try {
  await build({
    configFile: false,
    logLevel: "error",
    build: {
      outDir: tmp,
      emptyOutDir: true,
      rolldownOptions: {
        input: { analysis: "src/analysis.ts", media: "src/media.ts" },
        preserveEntrySignatures: "strict",
        output: { entryFileNames: "[name].js" },
      },
    },
  });
  server = await preview({
    configFile: false,
    build: { outDir: tmp },
    preview: { host: "127.0.0.1", port: 0 },
  });
  b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const p = await b.newPage();
  const origin = server.resolvedUrls.local[0];
  await writeFile(path.join(tmp, "index.html"), "<!doctype html>");
  await p.goto(origin);
  const result = await p.evaluate(async () => {
    const { analyzeClip, analyzeReference, similarity } =
      await import("/analysis.js");
    const { video, paint } = await import("/media.js");
    const v = await video("/demo/01.webm");
    const clip = await analyzeClip(v, "v0", "01.webm");
    const still = new Image();
    still.src = "/demo/2.jpg";
    await still.decode();
    const style = await analyzeReference(still);
    const reel = await analyzeReference(v);
    const c = document.createElement("canvas");
    const shot = { clipId: "v0", start: 0, end: v.duration, offset: 0 };
    const plan = {
      format: "9:16",
      style: { ...style, grain: 60 },
      clips: [clip],
      words: [],
    };
    const snapshot = (t, raw = false) => {
      paint(c, plan, v, t, shot, raw);
      return c.toDataURL();
    };
    const a = snapshot(0.5),
      same = snapshot(0.5) === a,
      grain = snapshot(0.6) !== a;
    const crop = [c.width, c.height];
    plan.style.strength = 0;
    const neutral = snapshot(0.5) === snapshot(0.5, true);
    plan.style.strength = 100;
    plan.style.grain = 0;
    const image = snapshot(0.5),
      palette = [...style.palette];
    plan.style.palette[3] = "#00ff00";
    const highlights = snapshot(0.5) !== image;
    return {
      tags: clip.tags,
      count: clip.moments.length,
      bounded: clip.moments.every(
        (m) => m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1,
      ),
      similarity: similarity(clip, clip),
      reel: reel.pace,
      palette,
      same,
      grain,
      crop,
      neutral,
      highlights,
    };
  });
  console.log(result);
  assert(result.same && result.grain && result.neutral && result.highlights);
  assert(result.bounded && result.similarity === 1 && result.count > 2);
  assert(
    result.palette.length === 4 && result.reel >= 0.75 && result.reel <= 5,
  );
  assert.deepEqual(result.crop, [720, 1280]);
  assert(result.tags.some((t) => t.toLowerCase().includes("balloon")));
  const offline = await b.newPage();
  await offline.route("**/vision/**", (r) => r.abort());
  await offline.goto(origin);
  const fallback = await offline.evaluate(async () => {
    const { analyzeClip } = await import("/analysis.js");
    const { video } = await import("/media.js");
    const clip = await analyzeClip(
      await video("/demo/01.webm"),
      "fallback",
      "01.webm",
    );
    return (
      clip.tags.length === 2 &&
      clip.moments.every((m) => m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1)
    );
  });
  assert(fallback);
  console.log(
    "PASS • MobileNet, blocked-model fallback, bounded motion, palette, timing, deterministic grade and portrait output",
  );
} finally {
  await b?.close();
  server?.httpServer.close();
  await rm(tmp, { recursive: true, force: true });
}
