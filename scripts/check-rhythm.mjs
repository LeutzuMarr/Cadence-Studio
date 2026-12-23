import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeMusic, direct, preset } from "../src/engine.ts";

const rate = 8000,
  duration = 24;
const right = new Float32Array(duration * rate),
  silence = right.slice(),
  hits = [];
const mock = (a, b) => ({
  sampleRate: rate,
  duration,
  numberOfChannels: b ? 2 : 1,
  getChannelData: (i) => (i ? b : a),
});
for (let i = 0, t = 0.13; t < duration - 0.1; t += 0.56 - 0.0025 * i, i++) {
  hits.push(t);
  const start = Math.round(t * rate);
  for (let j = 0; j < 800; j++)
    right[start + j] =
      Math.sin(j * 0.1) * Math.exp(-j / 200) * (i % 4 ? 0.4 : 1);
}
for (const buf of [
  mock(silence, right),
  mock(
    right,
    right.map((x) => -x),
  ),
]) {
  const m = analyzeMusic(buf, "drifting");
  const within = hits.filter((t) =>
    m.beats.some((b) => Math.abs(t - b) < 0.025),
  );
  console.log(m.bpm, m.confidence, m.timing, within.length, hits.length);
  assert.equal(m.timing, "adaptive");
  assert.ok(within.length / hits.length > 0.94);
  assert.ok(
    m.beats.every(
      (x, i) => x >= 0 && x < duration && (!i || x > m.beats[i - 1]),
    ),
  );
  assert.ok(m.downbeats.every((t) => m.beats.includes(t)));
}
const quiet = analyzeMusic(mock(silence), "quiet");
assert.equal(quiet.confidence, 0);
assert.equal(quiet.timing, "estimated");
assert.deepEqual(quiet.sections, [{ name: "Free time", start: 0 }]);
const f = readFileSync(
  new URL("../public/demo/Dawn.wav", import.meta.url),
).subarray(44);
const dawn = analyzeMusic(
  {
    sampleRate: 32000,
    duration,
    numberOfChannels: 2,
    getChannelData: (i) =>
      Float32Array.from(
        { length: 32000 * 24 },
        (_, j) => f.readInt16LE(4 * j + i * 2) / 32768,
      ),
  },
  "Dawn.wav",
);
assert.equal(dawn.bpm, 120);
assert.equal(dawn.peak, 16);
assert.equal(dawn.timing, "steady");
assert.deepEqual(
  dawn.downbeats,
  Array.from({ length: 12 }, (_, i) => i * 2),
);
console.log(
  "PASS • drifting pulse, right-only, anti-phase stereo, silence and bundled Dawn",
);

const sources = Array.from({ length: 3 }, (_, i) => ({
  id: String(i),
  name: i + ".webm",
  duration: 6,
  width: 1080,
  height: 720,
  color: "#cceeff",
  tags: ["guitar", "Warm", "Calm"],
  score: 90 - i,
  moments: Array.from({ length: 12 }, (_, k) => ({
    time: k * 0.5 + 0.25,
    score: 90 - i,
    sharpness: 0.7,
    shake: 0,
    motion: 0,
    direction: "Still",
    light: 0.12,
    x: 0.5,
    y: 0.5,
  })),
}));
const film = direct(sources, dawn, preset("Cinematic"), 24);
assert.match(film.title, /Guitar/);
assert.match(film.suggestion, /daylight/);
assert.match(film.logline, /guitar/);
const short = direct(sources, quiet, preset("Cinematic"), 3);
assert.ok(short.shots.every((s) => s.reason.includes("estimated grid")));
assert.ok(short.script.split(/\s+/).length <= 3 * 2.15);
const hero = film.shots.find((s) => s.role === "Climax");
const locked = { ...hero, locked: true };
const redo = direct(sources, dawn, preset("Energetic"), 24, [locked]);
assert.deepEqual(
  redo.shots.find((s) => s.id === locked.id),
  locked,
);
assert.throws(
  () =>
    direct(sources, dawn, preset("Travel"), 24, [{ ...locked, offset: NaN }]),
  /Invalid locked/,
);
assert.throws(
  () => direct(sources, dawn, preset("Travel"), 24, [locked, locked]),
  /Invalid locked/,
);
const tiny = direct(
  [{ ...sources[0], duration: 0.45 }],
  dawn,
  preset("Travel"),
  3,
);
assert.ok(tiny.shots.some((s) => s.start === 0.5));
assert.ok(tiny.shots.every((s) => s.offset + s.end - s.start <= 0.450001));
console.log(
  "PASS • story cues, narration length, lock errors and sub-beat sources",
);
