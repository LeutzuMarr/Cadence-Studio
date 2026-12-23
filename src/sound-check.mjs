// Isolated smoke test for production worker bundles. Optional network use:
// node src/sound-check.mjs --models downloads about 685 MB from Hugging Face.
import { chromium } from "playwright";
import { build, preview } from "vite";
import { mkdtemp, rm, writeFile, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const outDir = await mkdtemp(join(tmpdir(), "cadence-audio-"));
const options = {
  configFile: false,
  publicDir: false,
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
    "<!DOCTYPE html><title>Cadence test</title>",
  );
  server = await preview({
    ...options,
    preview: {
      host: "127.0.0.1",
      port: 0,
      headers: { "Access-Control-Allow-Origin": "*" },
    },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const page = await browser.newPage();
  page.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  page.on("console", (m) => console.log(m.text()));
  if (process.env.MODEL_MIRROR && process.argv.includes("--models")) {
    for (const dir of ["whisper-tiny", "m2m100_418M"]) {
      await cp(
        join(process.env.MODEL_MIRROR, dir),
        join(outDir, "models", dir),
        { recursive: true },
      );
    }
    await page.route("https://huggingface.co/**", (route) => {
      const path = new URL(route.request().url()).pathname
        .replace("/Xenova/", "models/")
        .replace("resolve/main/", "");
      return route.fulfill({
        status: 302,
        headers: {
          "Access-Control-Allow-Origin": "*",
          Location: server.resolvedUrls.local[0] + path,
        },
      });
    });
  }
  await page.goto(server.resolvedUrls.local[0]);
  const result = await page.evaluate(async (models) => {
    const s = await import("/sound.js");
    const music = new AudioBuffer({
      sampleRate: 44100,
      numberOfChannels: 1,
      length: 44100 * 6,
    });
    const plan = {
      music: {
        beats: [0, 0.5, 1, 1.5, 2, 2.5, 3],
        downbeats: [0, 2, 4],
        peak: 4,
      },
      duration: 6,
      shots: [{ start: 0 }, { start: 1 }],
      script: "Hello everyone. Welcome to the city of Rome.",
      voice: true,
      sfx: true,
      volume: 0.7,
    };
    const { mix, voice, sfx } = await s.mix(plan, music);
    const peaks = [mix, voice, sfx].map((buf) =>
      buf.getChannelData(0).reduce((a, b) => Math.max(a, Math.abs(b)), 0),
    );
    const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
      s.wav(mix).buffer,
    );
    const words = s.timedWords(plan.script, plan);
    const transcript = models ? await s.transcribe(voice, () => {}) : [];
    const translated = models
      ? await s.translate(words, "en", "it", () => {})
      : [];
    music.getChannelData(0).fill(0.1);
    const { mix: ducked } = await s.mix({ ...plan, sfx: false }, music);
    const stem = ducked.getChannelData(0);
    const bg = (i) => Math.atanh(stem[i] / 0.96) - voice.getChannelData(0)[i];
    return {
      peaks,
      duration: decoded.duration,
      channels: decoded.numberOfChannels,
      words: words.length,
      ordered: words.every(
        (w, i) =>
          w.start < w.end &&
          w.end <= plan.duration &&
          (!i || words[i - 1].end <= w.start),
      ),
      ducked: bg(48000) < 0.6 * bg(240000),
      transcript: transcript.map((w) => w.text).join(" "),
      translated: translated.map((w) => w.text).join(" "),
    };
  }, process.argv.includes("--models"));
  assert.equal(result.duration, 6);
  assert.equal(result.channels, 2);
  assert.equal(result.words, 8);
  assert.ok(result.ordered && result.ducked);
  assert.ok(result.peaks.every((p) => p > 0.03 && p < 1));
  if (process.argv.includes("--models")) {
    assert.match(result.transcript, /rome/i);
    assert.match(result.translated, /roma/i);
  }
  console.log("Audio checks passed", result);
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
