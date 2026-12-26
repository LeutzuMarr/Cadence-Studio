import type { Word } from "./types";

function clock(value: string) {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value);
  if (!match) return NaN;
  return (
    ((Number(match[1] || 0) * 60 + Number(match[2])) * 60 + Number(match[3])) *
      1000 +
    Number(match[4])
  );
}

// Accept one plain subtitle track. Parse in milliseconds and commit only
// after every cue has passed validation, including the last one.
export function readSubtitles(source: string, duration: number) {
  const blocks = source
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n(?:[ \t]*\n)+/);
  const vtt = /^WEBVTT(?:[ \t\n]|$)/.test(blocks[0]);
  if (vtt) {
    if (blocks[0].includes("-->"))
      throw Error("Leave a blank line after WEBVTT.");
    blocks.shift();
  }
  const words: Word[] = [];
  let previous = 0,
    count = 0;
  for (const block of blocks) {
    if (vtt && /^NOTE(?:[ \t\n]|$)/.test(block)) continue;
    const lines = block.split("\n");
    if (!lines[0].includes("-->") && (vtt || /^\d+$/.test(lines[0].trim())))
      lines.shift();
    const timing = /^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(
      lines.shift()?.trim() ?? "",
    );
    const label = "Cue " + ++count + " · ";
    if (!timing || lines.some((l) => l.includes("-->")))
      throw Error(label + "check the timestamp and blank lines.");
    const start = clock(timing[1]),
      end = clock(timing[2]);
    if (!(end > start)) throw Error(label + "check start and end times.");
    if (start < previous)
      throw Error(label + "overlaps a previous cue or is out of order.");
    if (end > duration * 1000 + 1e-6)
      throw Error(label + "ends outside the film.");
    const text = lines
      .join(" ")
      .replace(/<[^<>\n]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .trim();
    if (!text || /[\u0000-\u0008\u000b-\u001f\ufffd]/.test(text))
      throw Error(label + "expected plain UTF-8 text.");
    const tokens = text.split(/\s+/);
    if (tokens.length + words.length > 4000)
      throw Error("Use at most 4,000 words.");
    if (tokens.some((t) => t.length > 80))
      throw Error(label + "a word exceeds 80 characters.");
    if (end - start < tokens.length * 42)
      throw Error(label + "allow at least 42 ms per word.");
    const at = (i: number) =>
      (start + Math.round(((end - start) * i) / tokens.length)) / 1000;
    tokens.forEach((text, i) =>
      words.push({
        text,
        start: at(i),
        end: at(i + 1),
        ...(i === 0 ? { cueStart: true } : {}),
      }),
    );
    previous = end;
  }
  if (!words.length) throw Error("No timed cues found.");
  return words;
}

export function shiftTrack(words: Word[], duration: number, seconds: number) {
  if (
    !words.length ||
    !Number.isFinite(seconds) ||
    words[0].start + seconds < -1e-8 ||
    words.at(-1)!.end + seconds > duration + 1e-8
  )
    return;
  return words.map((w) => ({
    ...w,
    start: Math.max(0, w.start + seconds),
    end: Math.min(duration, w.end + seconds),
  }));
}

// Last word started at time t. In a pause the inspector stays on that
// word while the compositor draws nothing.
export function wordAt(words: Word[], t: number) {
  let low = 0,
    high = words.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (words[mid].start <= t) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}
export function lineBreak(prev: Word, w: Word) {
  return (
    w.cueStart || w.start - prev.end > 0.5 || /[.!?…]["”']?$/.test(prev.text)
  );
}
const groups = new WeakMap<Word[], Word[][]>();
export function captionLine(words: Word[], i: number) {
  let lines = groups.get(words);
  if (!lines) {
    lines = [];
    let line: Word[] = [];
    for (const [j, w] of words.entries()) {
      if (line.length === 4 || (j && lineBreak(words[j - 1], w))) line = [];
      line.push(w);
      lines.push(line);
    }
    groups.set(words, lines);
  }
  return lines[i];
}
