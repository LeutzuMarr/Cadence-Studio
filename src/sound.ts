import type { Plan, Word } from "./types";
type Progress = (s: string) => void;
function task<T>(
  worker: Worker,
  data: unknown,
  onProgress?: Progress,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const fail = (msg: string) => {
      clearTimeout(timer);
      worker.terminate();
      reject(new Error(msg));
    };
    const timer = setTimeout(
      () =>
        fail(
          "The local audio task timed out. Check your connection or shorten the input.",
        ),
      onProgress ? 300000 : 45000,
    );
    worker.onerror = () =>
      fail("Audio worker failed. Reload the page or try a smaller input.");
    worker.onmessage = ({ data }) => {
      if (data.progress) onProgress?.(data.progress);
      else if (data.error) fail(data.error);
      else {
        clearTimeout(timer);
        worker.terminate();
        resolve(data.result);
      }
    };
    worker.postMessage(data);
  });
}
function subtitleWorker() {
  return new Worker(new URL("./subtitleWorker.ts", import.meta.url), {
    type: "module",
  });
}
export async function transcribe(
  buffer: AudioBuffer,
  onProgress: Progress,
  language = "en",
): Promise<Word[]> {
  onProgress("Preparing Whisper · 44 MB on first use");
  const mono = await resample(buffer, 16000, 1, Math.min(buffer.duration, 180));
  if (!speechRegions(mono).length)
    throw Error(
      "No speech detected. Check your audio before downloading Whisper.",
    );
  return task(
    subtitleWorker(),
    { audio: mono.getChannelData(0), language },
    onProgress,
  );
}
export async function translate(
  words: Word[],
  from: string,
  to: string,
  onProgress: Progress,
): Promise<Word[]> {
  if (!words.length || from === to) return words;
  onProgress("Preparing M2M100 · 640 MB on first use");
  return task(subtitleWorker(), { words, from, to }, onProgress);
}
const rate = 48000;
async function resample(
  input: AudioBuffer,
  sampleRate: number,
  channels: number,
  duration: number,
) {
  const ctx = new OfflineAudioContext(
    channels,
    Math.max(1, Math.round(duration * sampleRate)),
    sampleRate,
  );
  const source = ctx.createBufferSource();
  source.buffer = input;
  source.connect(ctx.destination);
  source.start();
  return ctx.startRendering();
}
let cache: { script: string; buffer: AudioBuffer } | undefined;
async function synthesize(script: string) {
  if (cache?.script === script) return cache.buffer;
  if (!script.trim() || script.length > 1600)
    throw new Error("Use an English script of 1–1,600 characters.");
  const bytes = await task<Uint8Array>(
    new Worker(new URL("./speechWorker.ts", import.meta.url), {
      type: "module",
    }),
    script,
  );
  const ctx = new OfflineAudioContext(1, 1, rate);
  const buffer = await ctx.decodeAudioData(bytes.slice().buffer);
  cache = { script, buffer };
  return buffer;
}
// Treat sample-level noise as silence. A threshold relative to the upper
// speech envelope also works on quiet phone recordings and long tails.
function speechRegions(buffer: AudioBuffer) {
  const size = Math.max(1, Math.round(buffer.sampleRate * 0.02));
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  const levels: number[] = [];
  for (let i = 0; i < buffer.length; i += size) {
    let energy = 0;
    for (const samples of channels) {
      for (let j = i; j < Math.min(buffer.length, i + size); j++)
        energy += samples[j] ** 2;
    }
    levels.push(Math.sqrt(energy / (size * channels.length)));
  }
  const active = levels.filter((v) => v > 0.0005).sort((a, b) => a - b);
  if (!active.length) return [];
  const gate = Math.max(0.0005, active[Math.floor(active.length * 0.9)] * 0.09);
  const runs: { start: number; end: number }[] = [];
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] < gate) continue;
    const start = Math.max(0, (i * size) / buffer.sampleRate - 0.03);
    const end = Math.min(
      buffer.duration,
      ((i + 1) * size) / buffer.sampleRate + 0.05,
    );
    const prev = runs.at(-1);
    if (prev && start - prev.end < 0.15) prev.end = end;
    else runs.push({ start, end });
  }
  return runs.filter((r) => r.end - r.start >= 0.11);
}
export function snapWords(words: Word[], plan: Plan): Word[] {
  const valid = words
    .filter(
      (w) =>
        w.text.trim() && Number.isFinite(w.start) && Number.isFinite(w.end),
    )
    .map((w) => ({
      ...w,
      start: Math.max(0, w.start),
      end: Math.min(plan.duration, w.end),
    }))
    .filter((w) => w.end > w.start)
    .sort((a, b) => a.start - b.start);
  const result: Word[] = [];
  valid.forEach((w, i) => {
    const prev = result.at(-1);
    const shift = Math.min(
      0.085,
      (w.end - w.start) * 0.28,
      prev ? (prev.end - prev.start) * 0.28 : 0.085,
    );
    const candidate = plan.music.beats
      .filter(
        (b) => b >= 0 && b < plan.duration && Math.abs(w.start - b) <= shift,
      )
      .sort((a, b) => Math.abs(w.start - a) - Math.abs(w.start - b))[0];
    const start = candidate ?? w.start;
    if (prev) {
      if (start <= prev.start) return;
      if (prev.end > start || Math.abs(valid[i - 1].end - w.start) < 1e-6)
        prev.end = start;
    }
    result.push({ ...w, start });
  });
  return result;
}

// Whisper returns timestamps relative to the chosen source slice. Keep any
// parts of adjacent captions outside the slice, including partial cues.
export function replaceShotWords(
  p: Plan,
  s: { start: number; end: number },
  words: Word[],
): Word[] {
  const segment = snapWords(
    words.map((w) => ({
      ...w,
      start: w.start + s.start,
      end: Math.min(w.end + s.start, s.end),
    })),
    p,
  )
    .map((w) => ({
      ...w,
      start: Math.max(s.start, w.start),
      end: Math.min(s.end, w.end),
    }))
    .filter((w) => w.end > w.start);
  if (!segment.length)
    throw Error("No speech inside this shot. Existing captions were kept.");
  return [
    ...p.words
      .filter((w) => w.start < s.start)
      .map((w) => ({ ...w, end: Math.min(w.end, s.start) })),
    ...segment,
    ...p.words
      .filter((w) => w.end > s.end)
      .map((w) => ({ ...w, start: Math.max(w.start, s.end) })),
  ];
}

export function timedWords(
  text: string,
  plan: Plan,
  recording?: AudioBuffer,
): Word[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const weights = tokens.map(
    (w) => 1 + Math.sqrt(w.length) + (/[.,!?;:]$/.test(w) ? 1.5 : 0),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const source = plan.voice
    ? (recording ?? (cache?.script === text ? cache.buffer : undefined))
    : undefined;
  const runs = source
    ? speechRegions(source)
    : [
        {
          start: 0,
          end: Math.min(plan.duration, Math.max(1.3, total * 0.134)),
        },
      ];
  if (!runs.length)
    throw Error(
      "No voice detected. Choose a clearer recording or turn off narration.",
    );
  // Give long pauses priority when there are fewer tokens than regions.
  if (runs.length > tokens.length) {
    const cuts = new Set(
      runs
        .slice(1)
        .map((r, i) => ({ i: i + 1, gap: r.start - runs[i].end }))
        .sort((a, b) => b.gap - a.gap)
        .slice(0, tokens.length - 1)
        .map((r) => r.i),
    );
    for (let i = runs.length - 1; i > 0; i--)
      if (!cuts.has(i)) {
        runs[i - 1].end = runs[i].end;
        runs.splice(i, 1);
      }
  }
  const duration = runs.reduce((a, r) => a + r.end - r.start, 0);
  const cumulative = [0];
  for (const w of weights) cumulative.push(cumulative.at(-1)! + w);
  let first = 0,
    elapsed = 0;
  const result: Word[] = [];
  runs.forEach((r, i) => {
    elapsed += r.end - r.start;
    const target = (total * elapsed) / duration;
    const upper = tokens.length - (runs.length - i - 1);
    let last = first + 1;
    while (
      last < upper &&
      Math.abs(cumulative[last + 1] - target) <=
        Math.abs(cumulative[last] - target)
    )
      last++;
    const span = cumulative[last] - cumulative[first];
    const t = (k: number) =>
      r.start +
      ((r.end - r.start) * (cumulative[k] - cumulative[first])) / span;
    for (let k = first; k < last; k++)
      result.push({ text: tokens[k], start: t(k), end: t(k + 1) });
    first = last;
  });
  return snapWords(result, plan);
}
function effects(plan: Plan, length: number) {
  const buffer = new AudioBuffer({
    numberOfChannels: 1,
    sampleRate: rate,
    length,
  });
  const data = buffer.getChannelData(0);
  let seed = 2175;
  function shape(
    start: number,
    duration: number,
    voice: (t: number, f: number, n: number) => number,
  ) {
    let low = 0;
    const offset = Math.round(start * rate);
    const size = Math.round(duration * rate);
    for (let i = 0; i < size && offset + i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      low += 0.24 * (seed / 2147483648 - 1 - low);
      if (offset + i >= 0) data[offset + i] += voice(i / rate, i / size, low);
    }
  }
  const peak =
    plan.music.peak < plan.duration
      ? plan.music.peak
      : (plan.shots.find((s) => s.role.toLowerCase() === "climax")?.start ??
        plan.duration * 0.66);
  const accents = plan.music.downbeats.filter(
    (d) => d >= 0 && d < plan.duration - 0.1,
  );
  const impact = accents.reduce(
    (best, d) => (Math.abs(d - peak) < Math.abs(best - peak) ? d : best),
    accents[0] ?? peak,
  );
  shape(
    impact - 1.6,
    1.6,
    (t, f, n) =>
      f *
      f *
      Math.min(1, (1 - f) * 30) *
      (0.24 * n + 0.029 * Math.sin(2 * Math.PI * t * (140 + 290 * f))),
  );
  shape(
    impact,
    0.85,
    (t, f, n) =>
      Math.exp(-7 * f) *
      (0.25 * Math.sin(2 * Math.PI * (54 * t + 2 * (1 - Math.exp(-45 * t)))) +
        0.08 * n),
  );
  for (const shot of plan.shots.slice(1)) {
    if (Math.abs(shot.start - impact) < 0.45) continue;
    shape(
      shot.start - 0.095,
      0.255,
      (_, f, n) => 0.19 * n * Math.sin(Math.PI * f) ** 4,
    );
  }
  return buffer;
}
function rmsScale(data: Float32Array, target: number) {
  let energy = 0,
    count = 0;
  for (const x of data) {
    if (Math.abs(x) > 0.002) {
      energy += x * x;
      count++;
    }
  }
  return Math.min(5, target / Math.sqrt(energy / (count || 1) || 1));
}
export async function mix(
  plan: Plan,
  music: AudioBuffer,
  recording?: AudioBuffer,
  includeMusic = false,
): Promise<{
  mix: AudioBuffer;
  music?: AudioBuffer;
  voice?: AudioBuffer;
  sfx?: AudioBuffer;
}> {
  const master = await resample(music, rate, 2, plan.duration);
  const length = master.length;
  const voice = plan.voice
    ? await resample(
        recording ?? (await synthesize(plan.script)),
        rate,
        1,
        plan.duration,
      )
    : undefined;
  const sfx = plan.sfx ? effects(plan, length) : undefined;
  const speech = voice?.getChannelData(0);
  const fx = sfx?.getChannelData(0);
  // Remove microphone DC offset and low rumble before detecting dialogue.
  if (speech) {
    let previous = 0,
      y = 0;
    const pole = Math.exp((-2 * Math.PI * 60) / rate);
    for (let i = 0; i < length; i++) {
      const x = speech[i];
      y = pole * (y + x - previous);
      previous = x;
      speech[i] = y;
    }
  }
  const gain = speech ? rmsScale(speech, 0.16) : 1;
  const bed = includeMusic
    ? new AudioBuffer({ sampleRate: rate, length, numberOfChannels: 2 })
    : undefined;
  const bl = bed?.getChannelData(0),
    br = bed?.getChannelData(1);
  const left = master.getChannelData(0),
    right = master.getChannelData(1);
  const level =
    Math.min(rmsScale(left, 0.19), rmsScale(right, 0.19)) *
    Math.max(0, Math.min(1, plan.volume));
  const ahead = Math.round(0.025 * rate);
  let duck = 0,
    hold = 0;
  for (let i = 0; i < length; i++) {
    const fade = Math.min(
      1,
      i / (0.008 * rate),
      (length - 1 - i) / (0.35 * rate),
    );
    if (
      speech &&
      Math.max(Math.abs(speech[i]), Math.abs(speech[i + ahead] ?? 0)) * gain >
        0.014
    )
      hold = i + rate * 0.16;
    duck += hold > i ? (1 - duck) / 480 : -duck / 8500;
    if (speech) speech[i] = Math.tanh(speech[i] * gain) * fade;
    if (fx) fx[i] *= fade;
    const overlay = (speech?.[i] ?? 0) + (fx?.[i] ?? 0);
    const bg = level * fade * (1 - 0.76 * duck);
    if (bl && br) {
      bl[i] = 0.96 * Math.tanh(left[i] * bg);
      br[i] = 0.96 * Math.tanh(right[i] * bg);
    }
    left[i] = 0.96 * Math.tanh(left[i] * bg + overlay);
    right[i] = 0.96 * Math.tanh(right[i] * bg + overlay);
  }
  return { mix: master, voice, sfx, music: bed };
}

export function wav(buffer: AudioBuffer) {
  const { length, numberOfChannels: n, sampleRate: r } = buffer;
  const bytes = new Uint8Array(44 + length * n * 2),
    dv = new DataView(bytes.buffer);
  function put(offset: number, text: string) {
    bytes.set(new TextEncoder().encode(text), offset);
  }
  put(0, "RIFF");
  dv.setUint32(4, bytes.length - 8, true);
  put(8, "WAVEfmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, n, true);
  dv.setUint32(24, r, true);
  dv.setUint32(28, r * n * 2, true);
  dv.setUint16(32, n * 2, true);
  dv.setUint16(34, 16, true);
  put(36, "data");
  dv.setUint32(40, bytes.length - 44, true);
  for (let ch = 0; ch < n; ch++) {
    const channel = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++)
      dv.setInt16(
        44 + 2 * (n * i + ch),
        Math.round(32767 * Math.max(-1, Math.min(1, channel[i]))),
        true,
      );
  }
  return bytes;
}
