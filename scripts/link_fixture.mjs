// Run from the repository root with Node 22.12+.
import assert from "node:assert/strict";
import { createServer } from "vite";
import { writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  cacheDir: "node_modules/.vite-link-tests",
  appType: "custom",
});
try {
  const { editorPackage } = await server.ssrLoadModule("/src/link.ts");
  const p = {
    duration: 4,
    format: "16:9",
    volume: 0.7,
    sfx: false,
    voice: false,
    title: "Link QA",
    logline: "Offline handoff test",
    suggestion: "Capture a wide shot.",
    music: {
      name: "Dawn.wav",
      beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4],
      downbeats: [0, 2],
      bpm: 120,
      sections: [
        { start: 0, name: "Intro & <entry>" },
        { start: 2, name: "Drop" },
      ],
    },
    clips: ["01.webm", "02.webm"].map((name, id) => ({
      id: String(id),
      name,
      width: 960,
      height: 540,
      duration: 6,
    })),
    shots: [0, 1, 2].map((i) => ({
      id: String(i),
      start: i,
      end: i === 2 ? 4 : i + 1,
      clipId: String(i % 2),
      offset: 0.5 * i,
      locked: false,
      role: "Build",
      reason: "Best detail",
      ...(i === 0
        ? {
            framing: {
              mode: "manual",
              start: { zoom: 1.2, x: 0.3, y: 0.7 },
              end: { zoom: 2, x: 0.7, y: 0.3 },
              flip: true,
            },
            tone: { exposure: 0.25, saturation: 75 },
          }
        : {}),
    })),
    words: [
      { text: "Începe", start: 0.03, end: 0.44 },
      { text: "aici!", start: 0.48, end: 0.86 },
    ],
    grade: {shadows: -10, midtones: 8, highlights: -12, temperature: 18, tint: 1, vignette: 10, fade: 3},
    style: {
      palette: ["#EDB626"],
      preset: "Cinematic",
      placement: "bottom",
      transition: "cut",
      strength: 80,
      font: "Inter",
    },
  };
  const { wav } = await server.ssrLoadModule("/src/sound.ts");
  const master = wav({
    sampleRate: 48000,
    numberOfChannels: 2,
    length: p.duration * 48000,
    getChannelData() {
      return new Float32Array(this.length);
    },
  });
  await assert.rejects(
    editorPackage({ ...p, shots: p.shots.slice(1) }),
    /gap or overlap/,
  );
  await assert.rejects(
    editorPackage({ ...p, shots: p.shots.map((q) => ({ ...q, offset: 99 })) }),
    /Source ends/,
  );
  const output = process.argv[2] || "/tmp/cadence-link.zip";
  for (const words of [[], p.words]) {
    const archive = await editorPackage(
      { ...p, words },
      words.length ? { "mix.wav": master } : {},
    );
    await writeFile(output, new Uint8Array(await archive.arrayBuffer()));
    execFileSync("python3", ["scripts/validate_link.py", output], {
      stdio: "inherit",
    });
    execFileSync("python3", ["scripts/mock_resolve.py", output], {
      stdio: "inherit",
    });
    execFileSync("node", ["scripts/mock_adobe.mjs", output], {
      stdio: "inherit",
    });
  }
} finally {
  await server.close();
}
