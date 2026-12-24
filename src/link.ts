import { strToU8, zipSync, type Zippable } from "fflate";
import type { Plan, Word } from "./types";
import { reviewPlan } from "./review";
import { defaultTone, defaultFraming } from "./shot";
import resolveScript from "../scripts/CadenceResolve.py?raw";
import prepareScript from "../scripts/prepare_media.py?raw";
import aeScript from "../scripts/CadenceAE.jsx?raw";
import premiereScript from "../scripts/CadencePremiere.jsx?raw";
import instructions from "../LINK.md?raw";

const fps = 30;
const frame = (t: number) => Math.round(t * fps);
const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const source = (i: number) => "CS" + pad(i + 1, 6);
const file = (i: number) => source(i) + ".mov";
const json = (obj: unknown) => JSON.stringify(obj, null, 2);
const flat = (s: string) => s.replace(/[\u0000-\u001f]/g, " ").trim();
const xml = (s: string) =>
  flat(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const tc = (n: number) =>
  [
    Math.floor(n / 108000),
    Math.floor(n / 1800) % 60,
    Math.floor(n / 30) % 60,
    n % 30,
  ]
    .map((v) => pad(v))
    .join(":");
const csv = (rows: (string | number | boolean)[][]) =>
  rows
    .map((row) =>
      row
        .map((v) => {
          const s = flat(String(v));
          // Keep text beginning with spreadsheet operators inert when imported.
          return (
            '"' +
            (typeof v === "string" && /^[=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n") + "\r\n";
const stamp = (time: number, ass = false) => {
  const base = ass ? 100 : 1000,
    n = Math.round(time * base),
    sec = Math.floor(n / base);
  return (
    pad(Math.floor(sec / 3600), ass ? 1 : 2) +
    ":" +
    pad(Math.floor(sec / 60) % 60) +
    ":" +
    pad(sec % 60) +
    (ass ? "." : ",") +
    pad(n % base, ass ? 2 : 3)
  );
};
function timings(p: Plan, snap = false) {
  const words: Word[] = [];
  p.words.forEach((w, i) => {
    const text = flat(w.text);
    let start = Math.max(0, w.start);
    const end = Math.min(w.end, p.duration);
    if (snap) {
      const lower = words.at(-1)?.end ?? 0,
        upper = Math.min(end - 0.05, p.words[i + 1]?.start ?? p.duration);
      for (const beat of p.music.beats) {
        if (
          beat >= lower &&
          beat <= upper &&
          Math.abs(beat - w.start) <= 0.08
        ) {
          start = beat;
          break;
        }
      }
    }
    if (text && end - start >= 0.01) words.push({ text, start, end });
  });
  return words;
}
const srt = (words: Word[]) =>
  words
    .map(({ text, start, end }, i) =>
      [i + 1, stamp(start) + " --> " + stamp(end), text, ""].join("\r\n"),
    )
    .join("\r\n");
// Additional reading-speed captions preserve sentence breaks and pauses.
function phrases(words: Word[], portrait: boolean) {
  const cues: Word[] = [];
  const limit = portrait ? 27 : 42;
  let lines: string[] = [];
  const breakLine = () => {
    lines = [];
  };
  for (const w of words) {
    const prev = cues.at(-1),
      line = lines.at(-1) ?? "";
    const newLine = line.length + w.text.length + 1 > limit;
    if (
      !prev ||
      w.start - prev.end > 0.5 ||
      w.end - prev.start > 4.5 ||
      (newLine && lines.length >= 2) ||
      /[.!?…]["”']?$/.test(prev.text)
    ) {
      breakLine();
      lines.push(w.text);
      cues.push({ ...w });
      continue;
    }
    if (newLine) lines.push(w.text);
    else lines[lines.length - 1] = line + " " + w.text;
    prev.text = lines.join("\r\n");
    prev.end = w.end;
  }
  return cues;
}
function webvtt(cues: Word[]) {
  return (
    "WEBVTT\r\n\r\n" +
    cues
      .map(({ start, end, text }) =>
        [
          stamp(start).replace(",", ".") +
            " --> " +
            stamp(end).replace(",", "."),
          text.split("\r\n").map(xml).join("\r\n"),
          "",
        ].join("\r\n"),
      )
      .join("\r\n")
  );
}
function canvas(p: Plan) {
  return p.format === "9:16"
    ? [720, 1280]
    : p.format === "1:1"
      ? [720, 720]
      : [1280, 720];
}
function accent(p: Plan) {
  // Prefer a recipe hue with at least 4.5:1 contrast against the dark outline.
  return (
    p.style.palette.find((c) => {
      if (!/^#[0-9a-f]{6}$/i.test(c)) return false;
      const linear = c
        .slice(1)
        .match(/../g)!
        .map((x) => {
          const v = parseInt(x, 16) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
      return (
        0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2] > 0.22
      );
    }) ?? "#EDB626"
  );
}
function ass(p: Plan, words: Word[]) {
  const [width, height] = canvas(p);
  const color = accent(p).slice(1).match(/../g)!.reverse().join("");
  const font = flat(p.style.font).split(",")[0].replace(/['"]/g, "") || "Arial";
  const align = { top: 8, center: 5, bottom: 2 }[p.style.placement];
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: " + width,
    "PlayResY: " + height,
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Cadence," +
      font +
      ",56,&H00" +
      color +
      ",&H00FFFFFF,&H00181818,&H60000000,-1,0,0,0,100,100,0,0,1,3,1," +
      align +
      ",45,45,80,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...words.map(
      (w) =>
        "Dialogue: 0," +
        stamp(w.start, true) +
        "," +
        stamp(w.end, true) +
        ",Cadence,,0,0,0,,{\\kf" +
        Math.round((w.end - w.start) * 100) +
        "}" +
        w.text.replace(/[{}\\]/g, ""),
    ),
  ].join("\r\n");
}
function markers(p: Plan) {
  const { music: m, duration } = p;
  return [
    ...m.beats.map((t, i) => ({
      time: t,
      label:
        (m.downbeats.some((d) => Math.abs(d - t) < 0.01)
          ? "Downbeat "
          : "Beat ") +
        (i + 1),
    })),
    ...m.sections.map((s) => ({
      time: s.start,
      label: "Section • " + flat(s.name),
    })),
  ]
    .filter((m) => m.time >= 0 && frame(m.time) < frame(duration))
    .sort((a, b) => a.time - b.time);
}
function conform(p: Plan) {
  const reels = p.clips.map((clip, i) => ({
    id: clip.id,
    original: clip.name,
    reel: source(i),
    filename: file(i),
    width: clip.width,
    height: clip.height,
    frames: Math.max(1, frame(clip.duration)),
  }));
  const edits = p.shots.map((s) => {
    const reel = reels.find((c) => c.id === s.clipId);
    if (!reel) throw Error("Missing media for " + s.id);
    const start = frame(s.start),
      end = frame(s.end),
      inFrame = Math.max(0, frame(s.offset)),
      outFrame = inFrame + end - start;
    if (end <= start || !Number.isFinite(outFrame))
      throw Error("Invalid shot length for " + s.id);
    if (s.offset < 0 || outFrame > reel.frames + 1)
      throw Error(
        "Source ends before " + s.id + ". Replace the shot before exporting.",
      );
    reel.frames = Math.max(reel.frames, outFrame);
    return {
      start,
      end,
      inFrame,
      outFrame,
      reel: reel.reel,
      reason: s.reason,
      role: s.role,
      locked: s.locked,
    };
  });
  if (
    !edits.length ||
    edits.at(-1)!.end !== frame(p.duration) ||
    edits.some((e, i) => e.start !== (edits[i - 1]?.end ?? 0))
  ) {
    throw Error("Timeline has a gap or overlap. Re-cut before exporting.");
  }
  const [width, height] = canvas(p);
  return {
    fps,
    width,
    height,
    frames: frame(p.duration),
    reels: reels.filter((r) => edits.some((e) => e.reel === r.reel)),
    edits,
    markers: markers(p).map((m) => ({ ...m, frame: frame(m.time) })),
  };
}
type Conform = ReturnType<typeof conform>;
function edl(c: Conform) {
  return [
    "TITLE: CADENCE",
    "FCM: NON-DROP FRAME",
    "",
    ...c.edits.flatMap((e, i) => [
      pad(i + 1, 3) +
        "  " +
        e.reel +
        " V     C        " +
        [e.inFrame, e.outFrame, e.start, e.end].map(tc).join(" "),
      "* FROM CLIP NAME: " + e.reel + ".mov",
      "",
    ]),
  ].join("\r\n");
}
function xmeml(c: Conform) {
  const rate = "<rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>";
  const format = (w: number, h: number) =>
    "<samplecharacteristics>" +
    rate +
    "<width>" +
    w +
    "</width><height>" +
    h +
    "</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics>";
  const seen = new Set<string>();
  const tracks = c.edits
    .map((e, i) => {
      const r = c.reels.find((r) => e.reel === r.reel)!;
      const name = "<name>" + r.filename + "</name>",
        duration = "<duration>" + r.frames + "</duration>";
      const ref = seen.has(r.reel)
        ? '<file id="' + r.reel + '"/>'
        : '<file id="' +
          r.reel +
          '">' +
          name +
          "<pathurl>file://localhost/Media/" +
          r.filename +
          "</pathurl>" +
          rate +
          duration +
          "<media><video>" +
          format(r.width, r.height) +
          "</video></media></file>";
      seen.add(r.reel);
      return (
        '<clipitem id="clip-' +
        (i + 1) +
        '">' +
        name +
        duration +
        rate +
        "<start>" +
        e.start +
        "</start><end>" +
        e.end +
        "</end><in>" +
        e.inFrame +
        "</in><out>" +
        e.outFrame +
        "</out>" +
        ref +
        "<sourcetrack><mediatype>video</mediatype><trackindex>1</trackindex></sourcetrack></clipitem>"
      );
    })
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<!DOCTYPE xmeml>",
    '<xmeml version="5"><sequence id="cadence"><name>Cadence</name><duration>' +
      c.frames +
      "</duration>" +
      rate,
    "<media><video><format>" + format(c.width, c.height) + "</format><track>",
    tracks,
    "</track></video></media>",
    ...c.markers.map(
      (m) =>
        "<marker><name>" +
        xml(m.label) +
        "</name><in>" +
        m.frame +
        "</in><out>-1</out></marker>",
    ),
    "</sequence></xmeml>",
  ].join("\n");
}
// XMEML uses mono sequence tracks for each channel of a stereo source.
// Keep the picture-only timeline as a fallback for older host importers.
function withMix(c: Conform) {
  const rate = "<rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>";
  const span = "<duration>" + c.frames + "</duration>";
  const audio =
    "<samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics>";
  const file =
    '<file id="cadence-master"><name>mix.wav</name><pathurl>file://localhost/mix.wav</pathurl>' +
    rate +
    span +
    "<media><audio>" +
    audio +
    "<channelcount>2</channelcount></audio></media></file>";
  const tracks = [1, 2]
    .map(
      (n) =>
        '<track><clipitem id="mix-' +
        n +
        '"><name>mix.wav</name>' +
        span +
        rate +
        "<start>0</start><end>" +
        c.frames +
        "</end><in>0</in><out>" +
        c.frames +
        "</out>" +
        (n === 1 ? file : '<file id="cadence-master"/>') +
        "<sourcetrack><mediatype>audio</mediatype><trackindex>" +
        n +
        "</trackindex></sourcetrack></clipitem>" +
        "<outputchannelindex>" +
        n +
        "</outputchannelindex></track>",
    )
    .join("");
  return xmeml(c).replace(
    "</video></media>\n",
    "</video><audio><numOutputChannels>2</numOutputChannels><format>" +
      audio +
      "</format>" +
      tracks +
      "</audio></media>\n",
  );
}
export function social(p: Plan) {
  const tag =
    p.format === "9:16"
      ? "#Reels #Shorts"
      : p.format === "1:1"
        ? "#SquareVideo"
        : "#ShortFilm";
  return [
    p.title,
    p.logline,
    "",
    tag +
      " #" +
      (p.style.preset.replace(/[^\w]/g, "") || "Film") +
      " #CadenceStudio",
  ].join("\n");
}
export function report(p: Plan) {
  const review = reviewPlan(p);
  return [
    p.title,
    p.logline,
    "",
    p.duration.toFixed(2) +
      " seconds • " +
      p.format +
      " • " +
      p.shots.length +
      " shots from " +
      p.clips.length +
      " sources",
    p.music.name +
      " • " +
      p.music.bpm +
      " BPM • " +
      markers(p).filter((m) => !m.label.startsWith("Section")).length +
      " beats",
    "Look • " +
      p.style.preset +
      " at " +
      p.style.strength +
      "% • " +
      p.style.transition,
    "Audio • music " +
      Math.round(p.volume * 100) +
      "% • voice " +
      (p.voice ? "on" : "off") +
      " • effects " +
      (p.sfx ? "on" : "off"),
    "Captions • " + timings(p).length + " words",
    "Edit review • " +
      (review.beatAvailable
        ? `${review.onBeat}/${review.cuts} cuts within 80 ms of an estimated beat`
        : "No beat grid") +
      ` • ${review.used}/${review.sources} sources used • ${review.quality === undefined ? "Sampled quality unavailable" : `${review.quality}/100 mean sampled quality (not an aesthetic score)`} • ${review.locked} locked shots`,
    ...review.findings.map(
      (f) => `Inspect shot ${pad(f.index + 1)} • ${f.text}`,
    ),
    "",
    ...p.shots.map((s, i) =>
      [
        pad(i + 1),
        s.start.toFixed(2) + "–" + s.end.toFixed(2) + "s",
        s.role + (s.locked ? " (locked)" : ""),
        p.clips.find((c) => c.id === s.clipId)?.name +
          " @ " +
          s.offset.toFixed(2) +
          "s",
        s.reason,
        ...(s.mask
          ? [
              "Subject mask · " +
                s.mask.effect +
                " · " +
                s.mask.frames.length +
                " samples · " +
                (s.mask.enabled ? "enabled" : "bypassed"),
            ]
          : []),
        ...(s.framing || s.tone
          ? [
              `Shot attributes: ${s.framing?.mode ?? "auto"}, zoom ${s.framing?.start.zoom ?? 1}×${s.framing?.end ? " → " + s.framing.end.zoom + "×" : ""}, ${s.framing?.flip ? "mirrored, " : ""}exposure ${s.tone?.exposure ?? 0} EV, saturation ${s.tone?.saturation ?? 100}%, temperature ${s.tone?.temperature ?? 0}, tint ${s.tone?.tint ?? 0}`,
            ]
          : []),
      ].join(" • "),
    ),
    "",
    "Next shot to try • " + p.suggestion,
  ].join("\n");
}
export async function editorPackage(
  p: Plan,
  extras: Record<string, Uint8Array> = {},
): Promise<Blob> {
  const c = conform(p),
    words = timings(p),
    readable = phrases(words, p.format === "9:16");
  const files: Record<string, string> = {
    "plan.json": json(p),
    "style.json": json({ ...p.style, grade: p.grade }),
    "shot-attributes.json": json({
      version: 1,
      note: "Browser crop, motion and color recipe. Framing curve [a, b] maps normalized shot time t to cubic progress with ordinates [0, a, b, 1]. Omitted means linear. Shot temperature and tint offset the film grade. Recreate manually in native editors. XML/EDL contain cuts only.",
      shots: p.shots.map((s) => ({
        id: s.id,
        clipId: s.clipId,
        start: s.start,
        end: s.end,
        framing: s.framing ?? defaultFraming,
        tone: s.tone ?? defaultTone,
        mask: s.mask,
      })),
    }),
    "conform.json": json(c),
    "how-it-was-made.txt": report(p),
    "social.txt": social(p),
    "platforms.json": json(
      (["16:9", "9:16", "1:1"] as const).map((format) => ({
        format,
        title: p.title,
        description: p.logline,
        copy: social({ ...p, format }),
      })),
    ),
    "timeline.edl": edl(c),
    "timeline.xml": xmeml(c),
    ...(extras["mix.wav"] ? { "timeline-mix.xml": withMix(c) } : {}),
    "captions-readable.srt": srt(readable),
    "captions.vtt": webvtt(readable),
    "markers.csv": csv([
      ["seconds", "frame", "label"],
      ...c.markers.map((m) => [m.time, m.frame, m.label]),
    ]),
    "cuts.csv": csv([
      [
        "shot",
        "reel",
        "source",
        "recordIn",
        "recordOut",
        "sourceIn",
        "sourceOut",
        "role",
        "locked",
        "why",
      ],
      ...c.edits.map((e, i) => [
        i + 1,
        e.reel,
        c.reels.find((r) => r.reel === e.reel)!.original,
        ...[e.start, e.end, e.inFrame, e.outFrame].map(tc),
        e.role,
        e.locked,
        e.reason,
      ]),
    ]),
    "words.csv": csv([
      ["start", "end", "word"],
      ...words.map((w) => [w.start, w.end, w.text]),
    ]),
    "captions.srt": srt(words),
    "captions-beats.srt": srt(timings(p, true)),
    "captions.ass": ass(p, words),
    "cadence.tsv": [
      [
        "STYLE",
        p.style.placement,
        encodeURIComponent(p.style.font),
        accent(p),
        c.frames,
        fps,
      ],
      ...c.markers.map((m) => ["MARK", m.time, encodeURIComponent(m.label)]),
      ...words.map((w) => ["WORD", w.start, w.end, encodeURIComponent(w.text)]),
    ]
      .map((row) => row.join("\t"))
      .join("\n"),
    "CadenceResolve.py": resolveScript,
    "prepare_media.py": prepareScript,
    "CadenceAE.jsx": aeScript,
    "CadencePremiere.jsx": premiereScript,
    "README.md": [
      "# Delivery options",
      "Use captions-readable.srt for phrases or captions.vtt for web playback. The other SRT files keep word-level timings.",
      ...(extras["mix.wav"]
        ? [
            "For linked picture and stereo sound try timeline-mix.xml. Relink mix.wav at package root and the prepared MOV files inside Media. Use timeline.xml and place mix.wav at sequence start if audio tracks do not import as expected. Keep separate stems muted when the master plays.",
          ]
        : []),
      "Shot framing, motion, color and subject masks are preserved in plan.json and shot-attributes.json. Film grade is included in style.json. Native XML/EDL and scripts do not automatically apply these picture adjustments; use the browser render or recreate them in the host.",
      "Host checks are simulated. Test on a duplicate project.",
      instructions,
    ].join("\n\n"),
  };
  const entries: Zippable = {};
  for (const [name, value] of Object.entries(files))
    entries[name] = strToU8(value);
  for (const [name, bytes] of Object.entries(extras))
    if (/^(?:mix|voice|sfx|music)\.wav$/.test(name))
      entries[name] = [bytes, { level: 0 }];
  const zipped = zipSync(entries, { level: 5 });
  return new Blob([zipped as Uint8Array<ArrayBuffer>], {
    type: "application/zip",
  });
}
