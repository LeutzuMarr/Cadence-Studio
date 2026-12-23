import assert from "node:assert/strict";
import { analyzeMusic, direct, preset } from "../src/engine.ts";

function pulseTrain(tempo, duration = 24, shift = 0.12) {
  const rate = 8000;
  const samples = new Float32Array(duration * rate);
  for (let i = 0; (i * 60) / tempo + shift < duration; i++) {
    const tick = Math.round(((i * 60) / tempo + shift) * rate);
    for (let j = 0; j < 800 && tick + j < samples.length; j++)
      samples[tick + j] =
        Math.sin(j * 0.1) *
        Math.exp(-j / 200) *
        (i === 24 ? 1 : i % 4 === 0 ? 0.68 : 0.38);
  }
  return analyzeMusic(
    { sampleRate: rate, duration, getChannelData: () => samples },
    "pulses",
  );
}
for (const tempo of [72, 90, 100, 120, 128, 140, 160]) {
  const m = pulseTrain(tempo);
  assert.equal(m.bpm, tempo);
  assert.ok(Math.abs(m.beats[0] - 0.12) < 0.03);
  assert.ok(m.downbeats[0] === m.beats[0]);
  assert.ok(m.energy.every((x) => x >= 0 && x <= 1));
}
console.log("PASS • seven synthetic tempos, offset, meter, levels");
const m = pulseTrain(120, 50, 0);
const clips = [6, 3, 0.75, 2, 5].map((duration, i) => ({
  duration,
  id: String(i),
  tags: ["Warm"],
  color: "#aacccf",
  name: i + ".webm",
  width: 720,
  height: 480,
  score: 92 - i,
  moments: [
    {
      time: 0.3,
      light: 0.5,
      score: 92 - i,
      motion: 0.3,
      shake: 0,
      sharpness: 0.8,
      x: 0.5,
      y: 0.5,
      direction: "Still",
    },
  ],
}));
function validate(p) {
  assert.equal(p.shots[0].start, 0);
  assert.equal(p.shots.at(-1).end, p.duration);
  assert.equal(p.shots.length, new Set(p.shots.map((s) => s.id)).size);
  for (const [i, s] of p.shots.entries()) {
    const source = p.clips.find((c) => c.id === s.clipId);
    assert.ok(source);
    assert.ok(s.reason && s.offset >= 0 && s.end > s.start);
    assert.ok(s.offset + s.end - s.start <= source.duration + 0.000001);
    if (i) assert.equal(s.start, p.shots[i - 1].end);
  }
}
const film = direct(clips, m, preset("Cinematic"), 24);
validate(film);
assert.equal(film.shots.find((s) => s.start === m.peak)?.clipId, "0");
const locks = film.shots
  .filter((_, i) => i % 3 === 1)
  .map((s) => ({ ...s, locked: true }));
for (const style of ["Energetic", "Moody", "Travel"]) {
  const recut = direct(clips, m, preset(style), 24, locks);
  validate(recut);
  assert.deepEqual(
    recut.shots.filter((s) => s.locked),
    locks,
  );
  assert.notDeepEqual(
    direct(clips, m, preset(style), 24).shots.map((s) => s.start),
    film.shots.map((s) => s.start),
  );
}
assert.equal(direct(clips, m, preset("Travel"), 47).duration, 40);
for (const n of [0.5, 1.3, 3.8, 12, 17.392, 24, 39.999]) {
  for (const sources of [clips, [clips[2]], [clips[1], clips[4]]]) {
    const cut = direct(sources, m, preset("Moody"), n);
    validate(cut);
    const frozen = cut.shots.map((s) => ({ ...s, locked: true }));
    const recut = direct(sources, m, preset("Travel"), n, frozen);
    assert.deepEqual(recut.shots, frozen);
  }
}
console.log(
  "PASS • hero, style changes, locks, 40s cap, 21 duration/source cases",
);
