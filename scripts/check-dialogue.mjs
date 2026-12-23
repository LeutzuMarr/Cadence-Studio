import { chromium } from "playwright";
import { build, preview } from "vite";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const outDir = await mkdtemp(join(tmpdir(), "cadence-dialogue-"));
const options = {
  configFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    outDir,
    emptyOutDir: true,
    rolldownOptions: {
      input: "src/sound.ts",
      preserveEntrySignatures: "strict",
      output: { entryFileNames: "sound.js" },
    },
  },
};
let browser, server;
try {
  await build(options);
  await writeFile(
    join(outDir, "index.html"),
    "<!doctype html><title>Dialogue QA</title>",
  );
  server = await preview({
    ...options,
    preview: { port: 0, host: "127.0.0.1" },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  const result = await page.evaluate(async () => {
    const sound = await import("/sound.js");
    const recording = new AudioBuffer({
      sampleRate: 48000,
      numberOfChannels: 1,
      length: 48000 * 5,
    });
    const score = new AudioBuffer({
      sampleRate: 48000,
      numberOfChannels: 2,
      length: 48000 * 5,
    });
    const r = recording.getChannelData(0);
    for (let i = 0; i < r.length; i++) {
      const t = i / 48000;
      if ((t > 0.5 && t < 1.4) || (t > 3 && t < 3.9))
        r[i] = 0.15 * Math.sin(2 * Math.PI * 320 * t);
    }
    score.getChannelData(0).fill(0.001);
    score.getChannelData(1).fill(0.9);
    const p = {
      duration: 5,
      script: "Take one. Take two.",
      voice: true,
      sfx: false,
      volume: 1,
      music: { beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5] },
      words: [
        { text: "first", start: 0, end: 0.55 },
        { text: "old", start: 0.6, end: 1.9 },
        { text: "last", start: 2.1, end: 3 },
      ],
    };
    const timed = sound.timedWords(p.script, p, recording);
    const middle = sound.replaceShotWords(p, { start: 0.6, end: 2 }, [
      { text: "new", start: 0, end: 2 },
    ]);
    const { music } = await sound.mix(p, score, recording, true);
    const right = music.getChannelData(1);
    let silence = false;
    try {
      await sound.transcribe(
        new AudioBuffer({
          numberOfChannels: 1,
          sampleRate: 16000,
          length: 16000,
        }),
        () => {},
      );
    } catch (e) {
      silence = e.message.startsWith("No speech detected");
    }
    return {
      timed,
      middle,
      silence,
      under: right[48000],
      between: right[110000],
      before: right[22000],
    };
  });
  assert.equal(result.timed.length, 4);
  assert.ok(result.timed[1].end < 1.6 && result.timed[2].start > 2.9);
  assert.equal(result.timed[0].start, 0.5);
  assert.deepEqual(
    result.middle.map((w) => w.text),
    ["first", "new", "last"],
  );
  assert.equal(result.middle[1].end, 2);
  assert.ok(result.silence);
  assert.ok(
    result.under < result.between * 0.5 &&
      result.between < 0.21 &&
      result.between > 0.15,
  );
  console.log(
    "PASS • pause boundaries, beat alignment, shot isolation, pre-download silence detection, stereo normalization, ducked music stem",
  );
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
