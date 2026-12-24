// Pure regression tests: saved data is untrusted until it has been checked
// against the current local source library and a continuous edit timeline.
import assert from "node:assert/strict";
import { restore } from "../src/restore.ts";
import { preset } from "../src/engine.ts";
import {
  splitShot,
  command,
  cutBounds,
  nextCut,
  rollCut,
} from "../src/actions.ts";
import { normalizeEdit } from "../src/commands.ts";
import { reviewPlan } from "../src/review.ts";
const moment = {
  time: 1,
  score: 90,
  sharpness: 0.8,
  shake: 0.1,
  light: 0.5,
  motion: 0.3,
  direction: "Still",
  x: 0.5,
  y: 0.5,
};
const clips = [0, 1].map((i) => ({
  id: `v${i}`,
  name: `take-${i}.webm`,
  duration: 6,
  width: 960,
  height: 540,
  tags: ["Warm"],
  color: "#cceeff",
  score: 90,
  moments: [moment],
}));
const p = {
  clips,
  music: {
    name: "music.wav",
    duration: 24,
    bpm: 120,
    beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    downbeats: [0, 2],
    energy: [0.8],
    sections: [{ start: 0, name: "Chorus" }],
    peak: 2,
  },
  duration: 4,
  format: "16:9",
  style: preset("Cinematic"),
  shots: [
    {
      id: "shot-1",
      clipId: "v0",
      start: 0,
      end: 2,
      offset: 1,
      role: "Hook",
      reason: "Test",
      locked: false,
    },
    {
      id: "shot-2",
      clipId: "v1",
      start: 2,
      end: 4,
      offset: 0,
      role: "Climax",
      reason: "Test",
      locked: false,
    },
  ],
  words: [{ text: "A", start: 0.2, end: 0.8 }],
  title: "Film",
  script: "A",
  logline: "A",
  suggestion: "B",
  voice: false,
  sfx: false,
  showTitle: true,
  volume: 0.7,
};
const file = (x) =>
  new File([typeof x === "string" ? x : JSON.stringify(x)], "edit-plan.json");
const invalid = async (mutate, pattern) => {
  const copy = structuredClone(p);
  mutate(copy);
  await assert.rejects(restore(file(copy), p), pattern);
};
const reopened = await restore(file(p), p);
assert.equal(reopened.duration, p.duration);
assert.equal(reopened.ordered, false);
assert.deepEqual(reopened.shots, p.shots);
await assert.rejects(restore(file("{"), p), /not valid JSON/);
await invalid((x) => (x.shots[1].id = x.shots[0].id), /duplicate/);
await invalid((x) => (x.clips[1].id = x.clips[0].id), /duplicate/);
await invalid((x) => (x.clips[1].name = x.clips[0].name), /duplicate/);
await invalid((x) => (x.clips[0].width = 1920), /Missing original footage/);
await invalid((x) => (x.shots[1].start = 2.1), /Invalid shot timing/);
await invalid((x) => (x.shots[0].offset = 5), /Invalid shot timing/);
await invalid((x) => (x.words[0].text = " "), /Invalid timeline/);
await invalid((x) => (x.music.name = "other.wav"), /original project song/);
const reordered = {
  ...p,
  clips: [
    { ...clips[1], id: "v0" },
    { ...clips[0], id: "v1" },
  ],
};
assert.equal((await restore(file(p), reordered)).shots[0].clipId, "v1");
const split = splitShot(p, p.shots[0], 0.9);
assert.equal(split.shots.length, 3);
assert.equal(split.shots[0].end, 1);
assert.equal(split.shots[1].offset, 2);
assert.equal(split.shots[1].clipId, "v0");
assert.throws(
  () =>
    splitShot(
      { ...p, shots: [{ ...p.shots[0], locked: true }, p.shots[1]] },
      { ...p.shots[0], locked: true },
      0.9,
    ),
  /unlocked/,
);
let next = p;
for (let i = 0; i < 2; i++)
  [next] = command(next, "Make it faster on the chorus", next.shots[0]);
assert.equal(new Set(next.shots.map((s) => s.id)).size, next.shots.length);
const bounds = cutBounds(p, 0);
assert.equal(bounds.min, 2);
assert.equal(nextCut(p, 0, -1, true), undefined);
assert.equal(nextCut(p, 0, 1, true), 2.5);
const rolled = rollCut(p, 0, 2.5);
assert.equal(rolled.shots[0].end, 2.5);
assert.equal(rolled.shots[1].start, 2.5);
assert.equal(rolled.shots[1].offset, 0.5);
assert.equal(rolled.shots[1].end, 4);
assert.equal(rolled.duration, p.duration);
assert.deepEqual(rolled.words, p.words);
assert.equal((await restore(file(rolled), p)).shots[1].offset, 0.5);
assert.equal(nextCut(rolled, 0, -1, true), 2);
assert.throws(() => rollCut(p, 0, 1.5), /source footage/);
assert.throws(() => rollCut(p, 0, NaN), /source footage/);
assert.equal(
  cutBounds({ ...p, shots: [{ ...p.shots[0], locked: true }, p.shots[1]] }, 0),
  undefined,
);
assert.equal(reviewPlan(p).onBeat, 1);
assert.equal(reviewPlan(p).used, 2);
assert.equal(reviewPlan(rollCut(p, 0, 2.2)).onBeat, 0);
assert.match(
  reviewPlan(rollCut(p, 0, 2.2)).findings.at(-1).text,
  /estimated beat/,
);
assert.equal(normalizeEdit("Înlocuiește cadrul 2"), "Replace shot 2");
assert.equal(normalizeEdit("Sblocca inquadratura 2"), "Unlock shot 2");
assert.equal(normalizeEdit("Culori mai calde"), "Warmer colors");
assert.equal(normalizeEdit("Taglia 2,5 secondi"), "Cut 2.5 seconds");
assert.equal(
  normalizeEdit("Adaugă subtitrare: Ciao și bună!"),
  "Add caption: Ciao și bună!",
);
assert.equal(command(p, "Volumul muzicii 40%", p.shots[0])[0].volume, 0.4);
assert.equal(command(p, "Formato 9:16", p.shots[0])[0].format, "9:16");
assert.throws(
  () => command(p, "Volume musica 120%", p.shots[0]),
  /between 0 and 100/,
);
console.log(
  "PASS • roll edit bounds, locks, source out-point, caption stability, beat review and explicit Italian/Romanian commands",
);
console.log(
  "PASS • round-trip, swapped source order, malformed JSON, duplicate identifiers, wrong media, timeline bounds, captions and repeatable split IDs",
);

import {
  cropRect,
  poseAt,
  moveShot,
  rippleDelete,
  duplicateShot,
  editShot,
} from "../src/shot.ts";
const frame = {
  mode: "manual",
  start: { zoom: 1.5, x: 0, y: 1 },
  end: { zoom: 3, x: 1, y: 0 },
  flip: true,
};
const tone = { exposure: 0.35, saturation: 66 };
const tuned = editShot(p, 0, { framing: frame, tone });
const changed = await restore(file(tuned), p);
assert.deepEqual(changed.shots[0], tuned.shots[0]);
await assert.rejects(
  restore(
    file({
      ...tuned,
      shots: [
        {
          ...tuned.shots[0],
          framing: { ...frame, start: { ...frame.start, zoom: 4 } },
        },
        p.shots[1],
      ],
    }),
    p,
  ),
  /exported by Cadence Studio/,
);
await assert.rejects(
  restore(
    file({
      ...tuned,
      shots: [
        { ...tuned.shots[0], tone: { ...tone, saturation: 201 } },
        p.shots[1],
      ],
    }),
    p,
  ),
  /exported by Cadence Studio/,
);
const middle = poseAt(tuned.shots[0], 1);
assert.deepEqual(middle, { zoom: 2.25, x: 0.5, y: 0.5 });
const crop = cropRect(1920, 1080, 720, 1280, tuned.shots[0], 0, {
  x: 0.4,
  y: 0.3,
});
assert.equal(crop.x, 0);
assert.ok(crop.y + crop.sh <= 1080.00001);
assert.ok(crop.sw / crop.sh === 720 / 1280);
assert.equal(crop.flip, true);
const cut = splitShot(tuned, tuned.shots[0], 0.9);
assert.deepEqual(poseAt(cut.shots[0], 1), middle);
assert.deepEqual(poseAt(cut.shots[1], 1), middle);
assert.deepEqual(poseAt(cut.shots[1], 1.5), poseAt(tuned.shots[0], 1.5));
const uneven = rollCut(tuned, 0, 2.5);
const moved = moveShot(uneven, 0, 1);
assert.equal(moved.shots[0].id, "shot-2");
assert.equal(moved.shots[0].end, 1.5);
assert.equal(moved.shots[1].start, 1.5);
assert.deepEqual(moved.shots[1].framing, frame);
assert.deepEqual(moved.words, p.words);
assert.equal(moved.shots[1].offset, 1);
const locked = {
  ...tuned,
  shots: [{ ...tuned.shots[0], locked: true }, tuned.shots[1]],
};
assert.throws(() => moveShot(locked, 0, 1), /Unlock/);
assert.throws(() => rippleDelete(locked, 0), /Unlock/);
assert.throws(() => duplicateShot(locked, 0), /Unlock/);
assert.throws(() => editShot(locked, 0, { tone }), /Unlock/);
assert.deepEqual(
  command(locked, "Make the intro darker", locked.shots[0])[0].shots[0],
  locked.shots[0],
);
const removed = rippleDelete(
  {
    ...tuned,
    words: [
      { text: "end", start: 1.75, end: 3 },
      { text: "late", start: 3, end: 3.5 },
    ],
  },
  0,
);
assert.equal(removed.duration, 2);
assert.equal(removed.shots[0].start, 0);
assert.deepEqual(removed.words, [{ text: "end", start: 1.75, end: 2 }]);
assert.throws(() => rippleDelete(removed, 0), /half a second/);
const duplicated = duplicateShot(tuned, 0);
assert.equal(duplicated.duration, 6);
assert.equal(duplicated.shots[1].start, 2);
assert.notEqual(duplicated.shots[1].id, duplicated.shots[0].id);
assert.deepEqual(duplicated.shots[1].framing, frame);
assert.deepEqual(duplicated.shots[1].tone, tone);
assert.throws(
  () => duplicateShot({ ...tuned, music: { ...p.music, duration: 4 } }, 0),
  /remaining soundtrack/,
);
let seed = 73;
const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
let trial = tuned;
for (let i = 0; i < 80; i++) {
  const n = trial.shots.length,
    at = Math.floor(random() * n);
  const action = Math.floor(random() * 3);
  if (action === 0 && n > 1) trial = moveShot(trial, at, (at + 1) % n);
  else if (action === 1 && n > 1) trial = rippleDelete(trial, at);
  else if (
    trial.duration + trial.shots[at].end - trial.shots[at].start <=
    p.music.duration
  )
    trial = duplicateShot(trial, at);
  let t = 0;
  for (const s of trial.shots) {
    assert.ok(Math.abs(s.start - t) < 1e-7);
    assert.ok(s.offset + s.end - s.start <= 6.00001);
    t = s.end;
  }
  assert.ok(Math.abs(t - trial.duration) < 1e-7);
  assert.equal(new Set(trial.shots.map((s) => s.id)).size, trial.shots.length);
  await restore(file(trial), p);
}
console.log(
  "PASS • crop bounds, keyframe continuity, lock protection, attribute recovery, ripple/duplicate/reorder and 80 seeded edit sequences",
);
