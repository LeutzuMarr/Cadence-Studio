// Execute the repository's own ExtendScript files against mock Adobe objects.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
const data = strFromU8(unzipSync(readFileSync(process.argv[2]))["cadence.tsv"]);
const rows = data.split("\n").map((s) => s.split("\t"));
const expectedWords = rows
  .filter((r) => r[0] === "WORD")
  .map((r) => decodeURIComponent(r[3]));
const expectedMarkers = rows
  .filter((r) => r[0] === "MARK")
  .map((r) => Number(r[1]));
const alerts = [],
  premiere = [],
  ae = [],
  words = [],
  keys = [];
class File {
  constructor() {
    this.exists = true;
  }
  static openDialog() {
    return {
      name: "cadence.tsv",
      open: () => true,
      read: () => data,
      close() {},
      parent: { fsName: "/mock" },
    };
  }
}
class MarkerValue {
  constructor(label) {
    this.label = label;
  }
}
class CompItem {
  duration = 60;
  frameDuration = 1 / 30;
  height = 720;
  width = 1280;
  layers = {
    addNull() {
      return {
        property: () => ({
          setValueAtTime(t) {
            ae.push(Math.round(t * 30));
          },
        }),
      };
    },
    addText(text) {
      words.push(text);
      return {
        property: () => ({
          value: {},
          setValue() {},
          property: () => ({
            value: {},
            setValue() {},
            setValueAtTime(t) {
              keys.push(t);
            },
          }),
        }),
      };
    },
  };
}
let tracks = 0;
const app = {
  project: {
    activeItem: new CompItem(),
    activeSequence: {
      markers: {
        createMarker(t) {
          premiere.push(t);
          return {};
        },
      },
      createCaptionTrack(item, t) {
        assert.equal(t, 0);
        tracks++;
        return true;
      },
    },
    rootItem: {
      createBin() {
        return { children: { numItems: 1, 0: {} } };
      },
    },
    importFiles() {
      return true;
    },
  },
  beginUndoGroup() {},
  endUndoGroup() {},
};
for (const host of ["Premiere", "AE"]) {
  runInNewContext(
    readFileSync(new URL("./Cadence" + host + ".jsx", import.meta.url), "utf8"),
    {
      File,
      MarkerValue,
      CompItem,
      app,
      alert: (s) => alerts.push(s),
      confirm: () => true,
      ParagraphJustification: { CENTER_JUSTIFY: 2 },
    },
  );
}
assert.equal(alerts.length, 2);
assert.ok(!alerts.some((s) => s.startsWith("Cadence Link:")), alerts.join(" "));
assert.deepEqual(premiere, expectedMarkers);
assert.deepEqual(ae, [
  ...new Set(expectedMarkers.map((t) => Math.round(t * 30))),
]);
assert.deepEqual(words, expectedWords);
assert.equal(keys.length, expectedWords.length * 2);
assert.equal(tracks, expectedWords.length ? 1 : 0);
console.log(
  "Adobe mocks OK •",
  premiere.length,
  "Premiere markers •",
  words.length,
  "AE text layers",
);
