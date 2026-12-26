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

{
  const { parseMask, packAlpha, unpackAlpha, alphaAt, maskEdit } =
    await import("../src/mask.ts");
  const { balance, curves, neutral } = await import("../src/grade.ts");
  const { creativeIntent, creativeEdit, channelEdit } =
    await import("../src/creative.ts");
  const { swap } = await import("../src/actions.ts");
  const constant = (v) => packAlpha(new Uint8Array(96 * 96).fill(v));
  const frames = [
    { at: 1, alpha: constant(0) },
    { at: 3, alpha: constant(15) },
  ];
  const ctl = new AbortController();
  const [masked] = await maskEdit(
    p,
    p.shots[0],
    parseMask("Maschează subiectul").task,
    async () => frames,
    ctl.signal,
    () => {},
  );
  assert.equal(masked.shots[0].mask.subject, false);
  assert.equal(parseMask("Sfoca lo sfondo").task.subject, false);
  assert.equal(parseMask("Blur the subject on shot 2").shot, 2);
  assert.throws(() => parseMask("mask only the face on the left"));
  const rgba = new Uint8ClampedArray(96 * 96 * 4);
  alphaAt(masked.shots[0].mask, 2, rgba);
  assert.equal(rgba[3], 128);
  assert.equal(unpackAlpha(frames[1])[0], 15);
  assert.equal(
    swap(masked, masked.shots[0], clips[1]).shots[0].mask,
    undefined,
  );
  assert.deepEqual(
    splitShot(masked, masked.shots[0], 1, false).shots[1].mask.frames,
    frames,
  );
  assert.equal(creativeIntent("Uniformizează expunerea"), "match");
  const [graded] = channelEdit(masked, "highlights -25");
  assert.equal(graded.grade.highlights, -25);
  assert.throws(() => channelEdit(p, "fade -1"));
  const [polished] = creativeEdit(graded, graded.shots[0], "polish");
  assert.equal(polished.shots[0].mask.frames, frames);
  for (const curve of curves(neutral))
    assert.ok(curve.every((v, i) => v === i));
  const protectedShot = { ...p.shots[0], locked: true };
  assert.equal(
    balance({ ...p, shots: [protectedShot] }).shots[0],
    protectedShot,
  );
  const reopen = (q) => restore(new File([JSON.stringify(q)], "plan.json"), p);
  const reopened = await reopen(graded);
  assert.deepEqual(reopened.grade, graded.grade);
  assert.deepEqual(reopened.shots[0].mask, graded.shots[0].mask);
  const invalid = structuredClone(graded);
  invalid.shots[0].mask.frames[0].alpha = "***";
  await assert.rejects(reopen(invalid));
  await assert.rejects(
    reopen({ ...graded, grade: { ...neutral, shadows: 150 } }),
  );
  console.log(
    "PASS • creative tools, exposure lock, LUT identity, mask interpolation, split and recovery",
  );
}

{
  const { planEdits } = await import("../src/copilot.ts");
  const { camera, reverseMotion } = await import("../src/motion.ts");
  const { curves, progressAt, defaultFraming } = await import("../src/shot.ts");
  const { shotGrade, looks, balance } = await import("../src/grade.ts");
  const { instructions, scope } = await import("../src/direction.ts");
  const fixture = {
    ...p,
    duration: 12,
    shots: Array.from({ length: 6 }, (_, i) => ({
      ...p.shots[i % 2],
      id: "s" + i,
      start: i * 2,
      end: i * 2 + 2,
    })),
  };
  const parse = (q, base = fixture, selection = []) =>
    planEdits(
      base,
      0,
      q,
      new AbortController().signal,
      async () => {
        throw Error("unexpected inference");
      },
      () => {},
      selection,
    );
  for (const [name, curve] of Object.entries(curves)) {
    const motion = { ...camera(defaultFraming, "panRight"), curve };
    const film = editShot(p, 0, { framing: motion });
    const s = film.shots[0],
      backwards = { ...s, framing: reverseMotion(motion) };
    assert.equal(progressAt(curve, 0), 0);
    assert.equal(progressAt(curve, 1), 1);
    for (const cutAt of [0.36, 0.81, 1, 1.63]) {
      const cut = splitShot(film, s, cutAt, false);
      const restored = await restore(file(cut), p);
      for (let j = 0; j <= 100; j++) {
        const t = j / 50,
          part = restored.shots[t < cutAt ? 0 : 1];
        const expected = poseAt(s, t).x;
        assert.ok(Math.abs(expected - poseAt(part, t).x) < 1e-10, name);
        assert.ok(
          Math.abs(expected - poseAt(backwards, 2 - t).x) < 1e-10,
          name,
        );
      }
    }
  }
  const mirrored = camera({ ...defaultFraming, flip: true }, "panRight");
  assert.ok(mirrored.start.x > mirrored.end.x);
  for (const curve of [[1, 0], [-1, 0.5], [1, 1.1], [0]])
    await invalid(
      (x) =>
        (x.shots[0].framing = { ...camera(defaultFraming, "push"), curve }),
      /edit plan/,
    );
  await invalid((x) => (x.shots[0].tone = { ...tone, tint: 101 }), /edit plan/);
  assert.deepEqual(
    (await parse("Pan to the right on the third shot")).preview,
    [2],
  );
  assert.deepEqual((await parse("Luminează al doilea cadru")).preview, [1]);
  assert.deepEqual(
    (await parse("Saturation 135% on shots 1, 3, and 5")).preview,
    [0, 2, 4],
  );
  for (const q of [
    'Caption on shot 3: "Three, two and one"',
    "Adaugă subtitrare pe cadrul 3: Three, two and one",
    "Sottotitolo sulla terza inquadratura: Three, two and one",
  ]) {
    const cap = (await parse(q)).next.words.filter((w) => w.start >= 4);
    assert.deepEqual(
      cap.map((w) => w.text),
      ["Three,", "two", "and", "one"],
    );
    assert.equal(cap[0].start, 4);
    assert.equal(cap.at(-1).end, 6);
  }
  await assert.rejects(parse("Caption on shot 5 hello"), /colon/);
  const detected = [];
  const mono = await planEdits(
    fixture,
    0,
    "Black and white background on shots 2 and 4",
    new AbortController().signal,
    async (s) => {
      detected.push(s.id);
      return [{ at: s.offset, alpha: "A".repeat(6144) }];
    },
    () => {},
  );
  assert.deepEqual(detected, ["s1", "s3"]);
  assert.equal(mono.next.shots[1].mask.effect, "mono");
  assert.equal(mono.next.shots[3].mask.subject, false);
  assert.equal(fixture.shots[1].mask, undefined);
  const multi = await parse(
    "Luminează cadrele 2 și 4 și panoramează spre dreapta; Saturație 125%; Temperatură -35",
  );
  assert.deepEqual(multi.preview, [1, 3]);
  assert.equal(multi.focus, 2);
  assert.deepEqual(multi.next.shots[1].tone, {
    exposure: 0.25,
    saturation: 125,
    temperature: -35,
  });
  assert.equal(multi.next.shots[1].framing.end.x, 0.82);
  assert.equal(multi.next.shots[2], fixture.shots[2]);
  assert.equal(multi.next.grade, undefined);
  assert.equal(balance(multi.next).shots[1].tone.temperature, -35);
  assert.equal(
    shotGrade(multi.next.shots[1].tone, looks.Amber).temperature,
    -5,
  );
  assert.deepEqual(
    (await restore(file(multi.next), fixture)).shots,
    multi.next.shots,
  );
  for (const [query, ids] of [
    ["On shots 2 to 4, pan right", [1, 2, 3]],
    ["Apropie lent pe cadrele 1, 3 și 5", [0, 2, 4]],
    ["Panoramica a sinistra sulle inquadrature 2 e 5", [1, 4]],
    ["Make the first shot darker", [0]],
    ["Mirror the last clip", [5]],
    ["Exposure -0.5 EV at 4s", [2]],
    ["Zoom 135% on the same source", [0, 2, 4]],
    ["Pan left on shots 2–5 and tilt up on shot 6", [1, 2, 3, 4, 5]],
    ["Please make shot 2 warmer", [1]],
    ["Blochează cadrele 2-4", [1, 2, 3]],
    ["Zoom in lent pe cadrul 2; Ease out", [1]],
    ["Set temperature to -20 on shot 2 and tint +8", [1]],
  ])
    assert.deepEqual((await parse(query)).preview, ids, query);
  assert.deepEqual((await parse("Tilt up", fixture, [1, 3])).preview, [1, 3]);
  const locked = (await parse("Lock shot 2")).next;
  await assert.rejects(
    parse("pan right on shots 1 to 3", locked),
    /Unlock Shot 2/,
  );
  assert.deepEqual(
    (await parse("Mirror all unlocked shots", locked)).preview,
    [0, 2, 3, 4, 5],
  );
  assert.equal(
    (await parse('Title: "Bună și bine; And 2"; Pan right on shot 3')).next
      .title,
    "Bună și bine; And 2",
  );
  assert.equal(
    (await parse('Caption: "shot 2 and shot 4"')).next.words[0].start,
    0,
  );
  for (const query of [
    "Mirror shot 0",
    "Mirror shots 4–2",
    "Mirror shots 2, 4 and 20",
    "Tilt up on shot 2 on shot 4",
    "Saturation 201%",
    "Zoom 0%",
    "Temperature +112 on shot 3",
    "Format 9:16 on shot 2",
    "Pan left at 12s",
    "Lock shots 1-20000000",
    "nu oglindi cadrul 2",
    "mirror the selection",
    "Reverse motion",
    "Mirror shot 2; exposure +1.5 EV",
    "Blur background on shots 1–5",
    "Pan left; Pan right; Tilt up; Tilt down; Mirror",
  ])
    await assert.rejects(parse(query), undefined, query);
  assert.equal(
    fixture.shots.every((x) => !x.framing && !x.tone && !x.locked),
    true,
  );
  assert.equal(
    instructions("Black and white on shot 2 and ease in and out").length,
    2,
  );
  assert.deepEqual(
    scope(fixture, 1, [], "pan left on the same source").targets,
    [1, 3, 5],
  );
  console.log(
    "PASS • motion continuity, reverse, shot white balance, multi-shot direction, locks, quoted labels and atomic failures",
  );
}

import { timingLimits, timingStep, retime } from "../src/timing.ts";
{
  const film = splitShot(p, p.shots[0], 1, false);
  film.shots[2].offset = 0.5;
  const original = structuredClone(film);
  assert.equal(timingStep(film, 1, "Slide", "beat", -1), -0.5);
  assert.equal(timingStep(film, 1, "Slide", "beat", 1), 0.5);
  assert.equal(timingStep(film, 1, "Slip", "frame", -1), -1 / 24);
  assert.equal(timingStep(film, 0, "Slide", "quarter", 1), undefined);
  assert.equal(timingStep(film, 2, "Slide", "frame", -1), undefined);
  assert.throws(() => retime(film, 1, "Slide", NaN));
  assert.throws(() => retime(film, 1, "Slide", -0.501));
  assert.throws(() => retime(film, 1, "Slide", 1.651));
  assert.throws(() => retime(film, 1, "Slip", 3.01));
  assert.throws(() => retime(film, 1, "Slip", -2.01));
  const changed = (i, patch) => ({
    ...film,
    shots: film.shots.map((s, j) => (j === i ? { ...s, ...patch } : s)),
  });
  for (const i of [0, 1, 2])
    assert.throws(() => retime(changed(i, { locked: true }), 1, "Slide", 0.1));
  assert.throws(() =>
    retime(changed(1, { mask: { enabled: false } }), 1, "Slip", 0.1),
  );
  assert.throws(() => retime(changed(0, { mask: {} }), 1, "Slide", 0.1));
  assert.throws(() => retime(changed(2, { mask: {} }), 1, "Slide", -0.1));
  assert.equal(timingLimits(changed(0, { offset: 5 }), 1, "Slide").max, 0);
  assert.equal(
    retime(changed(1, { mask: {} }), 1, "Slide", -0.1).shots[1].offset,
    2,
  );
  for (const tool of ["Slip", "Slide"]) {
    const { min, max } = timingLimits(film, 1, tool);
    for (let k = 0; k <= 48; k++) {
      const delta = min + ((max - min) * k) / 48;
      const next = retime(film, 1, tool, delta);
      const [a, b, c] = next.shots;
      assert.equal(a.end, b.start);
      assert.equal(b.end, c.start);
      assert.ok(Math.abs(b.end - b.start - 1) < 1e-8);
      assert.ok(Math.abs(c.offset + c.end - c.start - 2.5) < 1e-8);
      assert.ok(Math.abs(b.offset - 2 - (tool === "Slip" ? delta : 0)) < 1e-8);
      assert.ok(Math.abs(b.start - 1 - (tool === "Slide" ? delta : 0)) < 1e-8);
      assert.equal(next.words, film.words);
      assert.equal(next.music, film.music);
      assert.equal(next.duration, film.duration);
      assert.deepEqual((await restore(file(next), p)).shots, next.shots);
    }
  }
  assert.deepEqual(film, original);
  console.log(
    "Precision timing: 98 save/restore cases, both edges, locks, masks and beat steps passed.",
  );
}

import {
  cutWindow,
  outgoingTime,
  needsHold,
  shotEntry,
} from "../src/transition.ts";
assert.deepEqual(cutWindow(p, 0), { start: 1, end: 3 });
assert.equal(cutWindow(p, -1), undefined);
assert.equal(cutWindow(p, 1), undefined);
const short = {
  ...p,
  shots: [
    { start: 0.91, end: 1 },
    { start: 1, end: 1.11 },
  ],
};
assert.deepEqual(cutWindow(short, 0), { start: 0.91, end: 1.11 });
assert.equal(outgoingTime({ start: 0, end: 1 }), 23 / 24);
assert.equal(outgoingTime({ start: 0, end: 1.005 }), 1);
assert.equal(outgoingTime({ start: 0.998, end: 1 }), 0.998);
assert.equal(needsHold(p, p.shots[0], 0), false);
assert.equal(needsHold(p, p.shots[1], 2), true);
assert.equal(needsHold(p, p.shots[1], 2.25), false);
assert.equal(
  needsHold(p, { ...p.shots[1], mask: { enabled: true, effect: "matte" } }, 2),
  false,
);
for (const transition of ["fade", "cut", "flash"]) {
  const plan = { ...p, style: { ...p.style, transition } };
  const entry = shotEntry(plan, p.shots[1]);
  assert.ok(entry >= 2 && entry < 2.35);
  assert.equal(needsHold(plan, p.shots[1], entry), false);
  assert.ok(shotEntry(plan, short.shots[1]) < 1.11);
}
for (let frame = 1; frame <= 4320; frame++) {
  for (const drift of [-1e-8, 0, 1e-8]) {
    const end = frame / 24 + drift;
    const t = outgoingTime({ start: 0, end });
    assert.ok(t < end && (Math.round(t * 24) + 1) / 24 >= end);
  }
}
console.log(
  "PASS • cut preview spans, shot selection and 12,960 frame boundaries",
);

import { photoRamp } from "../src/grade.ts";
const photo = { colors: ["#061733", "#045580", "#12bfc3", "#f7eafa"], mix: 80 };
const ramp = photoRamp(photo);
assert.equal(ramp.length, 768);
assert.ok(ramp.every(Number.isFinite));
assert.equal(photoRamp(photo), ramp);
assert.ok(ramp[256 + 1] > ramp[255]);
const matched = { ...p, style: { ...p.style, photo } };
const reloadPhoto = (value) =>
  restore(new File([JSON.stringify(value)], "match.json"), p);
assert.deepEqual((await reloadPhoto(matched)).style.photo, photo);
for (const invalid of [
  { mix: -1 },
  { mix: 101 },
  { colors: ["red"] },
  { colors: ["#000000", "#000000", "#gggggg", "#111111"] },
]) {
  await assert.rejects(
    reloadPhoto({
      ...p,
      style: { ...p.style, photo: { ...photo, ...invalid } },
    }),
  );
}
console.log(
  "PASS • photo palette interpolation, cache, save and invalid inputs",
);

import { readSubtitles, shiftTrack, wordAt, captionLine } from "../src/subtitles.ts";
{
  const first="00:00:00,100 --> 00:00:01,000\r\n<i>Începe</i>\r\naici";
  const words=readSubtitles("\ufeff1\r\n"+first+"\r\n\r\n2\r\n00:00:01,000 --> 00:00:02,000\r\nAcum",2);
  assert.deepEqual(words.map(w=>w.start),[0.1,0.55,1]);
  assert.deepEqual((await restore(file({...p,words}),p)).words,words);
  assert.deepEqual(captionLine(words,1).map(w=>w.text),["Începe","aici"]);
  assert.deepEqual(captionLine(words,2),[words[2]]);
  const gap=[{start:0,end:0.4,text:"First"},{start:1,end:2,text:"Second"}];
  assert.deepEqual(captionLine(gap,0),[gap[0]]);
  assert.equal(shiftTrack(words,2,1/24),undefined);
  assert.equal(shiftTrack(words,3,-0.11),undefined);
  assert.equal(shiftTrack(words,3,NaN),undefined);
  assert.equal(shiftTrack(words,2,-0.1)[0].start,0);
  assert.equal(shiftTrack(words,3,1/24)[2].start,1+1/24);
  assert.equal(words[0].start,0.1);
  const vtt=readSubtitles("WEBVTT\n\nNOTE test\n\nid\n00:00.010 --> 00:00.950 align:start\nA &amp; B",1);
  assert.equal(vtt.map(w=>w.text).join(" "),"A & B");
  for (const bad of ["","WEBVTT","00:00.000 --> 00:00.001\nx",first+"\n\n00:00.900 --> 00:02.000\nx",first+"\n00:01.100 --> 00:02.000\nx","00:00.000 --> 00:03.000\nx","00:00.000 --> 00:01.000\n"+"x".repeat(81),"00:01.000 --> 00:00.000\nx","00:60.000 --> 00:61.000\nx"]) assert.throws(()=>readSubtitles(bad,2));
  const many=readSubtitles("00:00.000 --> 03:00.000\n"+"x ".repeat(4000),180);
  assert.throws(()=>readSubtitles("00:00.000 --> 03:00.000\n"+"x ".repeat(4001),180));
  assert.equal(wordAt(many,-1),-1);
  many.forEach((w,i)=>assert.equal(wordAt(many,w.start),i));
  console.log("PASS • subtitle parsing, grouping, recovery, bounded track shift and 4,000 word boundaries");
}
