import assert from "node:assert/strict";
import {
  collectMedia,
  mediaKind,
  replaceFile,
  sortTakes,
  maxClips,
} from "../src/importQueue.ts";
const file = (name, type = "") => new File(["test"], name, { type });
const a = file("take10.MOV"),
  b = file("take2.webm"),
  c = file("take2.webm", "video/webm");
const song = file("mic.webm", "audio/webm");
const batch = collectMedia(
  [a],
  [b, c, song, file("x.mp3"), file("ref.JPG"), file("x.txt")],
);
assert.equal(batch.song, song);
assert.equal(batch.files.length, 2);
assert.equal(batch.files[1], b);
assert.equal(batch.image.name, "ref.JPG");
assert.match(batch.message, /Duplicate.*Unsupported.*first soundtrack/);
assert.equal(mediaKind(file("take.ogg", "video/ogg")), "video");
assert.equal(sortTakes(batch.files)[0], b);
assert.equal(batch.files[0], a);
assert.equal(replaceFile(batch.files, b, c)[1], c);
assert.throws(() => replaceFile(batch.files, a, c), /already/);
assert.throws(() => replaceFile(batch.files, b, song), /video/);
const full = Array.from({ length: maxClips }, (_, i) => file(i + ".mp4"));
assert.equal(collectMedia(full, [full[0]]).files.length, maxClips);
assert.throws(() => collectMedia(full, [song, b]), /Nothing added/);
console.log(
  "PASS • exclusive media roles, stable duplicates, natural sort, replacement, batch limits",
);
