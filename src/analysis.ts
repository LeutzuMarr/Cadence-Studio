import type { Clip, Moment, Style } from "./types";
const W = 64,
  H = 36;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
const hex = (rgb: number[]) =>
  "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const context = c.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas analysis requires a modern browser");
  return context;
};
async function seek(v: HTMLVideoElement, t: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (Math.abs(v.currentTime - t) < 0.001 && !v.seeking && v.readyState >= 2)
    return;
  await new Promise<void>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      v.removeEventListener("seeked", success);
      v.removeEventListener("error", fail);
    };
    const abort = () => {
      done();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", abort, { once: true });
    const success = () => {
      done();
      resolve();
    };
    const fail = () => {
      done();
      reject(
        new Error("Cannot read this frame. Try an H.264 MP4 or VP8 WebM."),
      );
    };
    const timer = setTimeout(fail, 6000);
    v.addEventListener("seeked", success);
    v.addEventListener("error", fail);
    v.currentTime = t;
  });
}
function measure(ctx: CanvasRenderingContext2D, source: CanvasImageSource) {
  ctx.drawImage(source, 0, 0, W, H);
  const pixels = ctx.getImageData(0, 0, W, H).data;
  const gray = new Float32Array(W * H);
  const rgb = [0, 0, 0];
  let mean = 0,
    square = 0;
  for (let i = 0; i < gray.length; i++) {
    const j = i * 4;
    for (let k = 0; k < 3; k++) rgb[k] += pixels[j + k] / gray.length;
    const l =
      (0.2126 * pixels[j] + 0.7152 * pixels[j + 1] + 0.0722 * pixels[j + 2]) /
      255;
    mean += l / gray.length;
    square += (l * l) / gray.length;
    gray[i] = l;
  }
  let edges = 0,
    sx = 0,
    sy = 0,
    total = 0,
    noise = 0;
  const rows = [0, 0, 0];
  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      const k = i + j * W,
        x = (i + 0.5) / W,
        y = (j + 0.5) / H;
      const lap = Math.abs(
        4 * gray[k] - gray[k - 1] - gray[k + 1] - gray[k + W] - gray[k - W],
      );
      edges += lap;
      if (lap < 0.08) noise += lap;
      if (gray[k] > 0.8 && lap > 0.5) rows[Math.floor(y * 3)]++;
      const saliency =
        (lap + 0.0001) * (1 - 0.9 * ((x - 0.5) ** 2 + (y - 0.5) ** 2));
      sx += x * saliency;
      sy += y * saliency;
      total += saliency;
    }
  return {
    gray,
    pixels,
    rgb,
    x: sx / total,
    y: sy / total,
    rows,
    light: mean,
    contrast: Math.sqrt(Math.max(0, square - mean * mean)),
    sharpness: 1 - Math.exp((-edges / (W * H)) * 8),
    noise: noise / (W * H),
  };
}
type Frame = ReturnType<typeof measure>;
// Coarse global translation via minimum block-matching error. A small cost
// on large translations keeps a featureless sky from reporting a pan.
function flow(a: Frame, b: Frame) {
  let best = Infinity,
    dx = 0,
    dy = 0,
    delta = 0;
  for (let y = -3; y <= 3; y++)
    for (let x = -4; x <= 4; x++) {
      let sum = 0,
        n = 0;
      for (let j = 4; j < H - 4; j += 2)
        for (let i = 5; i < W - 5; i += 2) {
          const idx = i + W * j;
          sum += Math.abs(a.gray[idx] - b.gray[idx + x + W * y]);
          n++;
        }
      const cost = sum / n + 0.002 * Math.hypot(x, y);
      if (!x && !y) delta = cost;
      if (cost < best) {
        best = cost;
        dx = x;
        dy = y;
      }
    }
  const direction =
    dx === 0 && dy === 0
      ? "Still"
      : Math.abs(dx) >= Math.abs(dy)
        ? dx > 0
          ? "Right"
          : "Left"
        : dy > 0
          ? "Down"
          : "Up";
  return {
    dx,
    dy,
    delta,
    residual: best,
    direction,
    motion: clamp(delta * 3 + Math.hypot(dx, dy) * 0.08),
  };
}
// Stabilize the background before measuring local motion. Large whole-frame
// changes are likely edits, not a subject walking across a static background.
function movingAnchor(
  a: Frame | undefined,
  b: Frame,
  move: ReturnType<typeof flow>,
) {
  if (!a || move.residual > 0.17) return b;
  let sx = 0,
    sy = 0,
    mass = 0;
  for (let y = 4; y < H - 4; y++)
    for (let x = 5; x < W - 5; x++) {
      const i = x + y * W;
      const err = Math.abs(b.gray[i] - a.gray[i - move.dx - W * move.dy]);
      const weight = Math.max(0, err - 0.04 - move.residual) ** 2;
      sx += (weight * (x + 0.5)) / W;
      sy += (weight * (y + 0.5)) / H;
      mass += weight;
    }
  if (mass < 0.15) return b;
  const w = Math.min(0.65, mass / 6);
  return {
    x: b.x * (1 - w) + (w * sx) / mass,
    y: b.y * (1 - w) + (w * sy) / mass,
  };
}
type View = Awaited<ReturnType<typeof import("./vision").infer>>;
// Track only the agreed label. Using the offsets locally avoids carrying an
// early detection throughout the take if the subject leaves the frame.
function track(moments: Moment[], views: Map<number, View>, label?: string) {
  const points = [...views.entries()].sort((a, b) => a[0] - b[0]);
  const refined = moments.map((m, i) => {
    let mass = 0,
      sx = 0,
      sy = 0;
    for (const [j, v] of points) {
      if (v.label !== label || v.confidence < 0.1) continue;
      const w =
        Math.exp(-Math.abs(i - j) / 1.45) * Math.min(1, v.confidence * 2);
      sx += w * (v.x - moments[j].x);
      sy += w * (v.y - moments[j].y);
      mass += w;
    }
    const w = Math.min(0.8, mass) / Math.max(0.001, mass);
    return { x: clamp(m.x + w * sx), y: clamp(m.y + w * sy) };
  });
  // Symmetric smoothing avoids the delay of a causal filter during a pan.
  for (const [i, m] of moments.entries()) {
    const l = refined[i - 1] ?? refined[i],
      r = refined[i + 1] ?? refined[i];
    m.x = round(0.2 * l.x + 0.6 * refined[i].x + 0.2 * r.x);
    m.y = round(0.2 * l.y + 0.6 * refined[i].y + 0.2 * r.y);
  }
}
// Stable keys let structured-cloned plans reuse embeddings without shipping
// raw activations. Bound the feature cache for long-lived editor sessions.
const embeddings = new Map<string, Float32Array>();
const key = (clip: Clip) =>
  [clip.id, clip.name, clip.duration, clip.color].join("|");
export function similarity(a: Clip, b: Clip) {
  if (a.id === b.id) return 1;
  const x = embeddings.get(key(a)),
    y = embeddings.get(key(b));
  if (x && y) return x.reduce((sum, v, i) => sum + v * y[i], 0);
  return a.color === b.color ? 0.9 : 0;
}
export async function analyzeClip(
  video: HTMLVideoElement,
  id: string,
  name: string,
  signal?: AbortSignal,
): Promise<Clip> {
  signal?.throwIfAborted();
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration < 0.05)
    throw new Error("Choose a video with a known duration of at least 50 ms.");
  video.pause();
  const model = import("./vision").catch(() => undefined);
  const context = canvas(W, H),
    thumb = canvas(224, 224),
    center = canvas(224, 224);
  const count = Math.max(2, Math.min(18, Math.ceil(duration * 2)));
  const moments: Moment[] = [];
  const anchors = new Map<number, HTMLCanvasElement>();
  const targetCount = Math.min(
    count,
    Math.min(7, Math.max(3, Math.ceil(duration / 2))),
  );
  const indices = new Set(
    Array.from({ length: targetCount }, (_, i) =>
      Math.round((i * (count - 1)) / (targetCount - 1)),
    ),
  );
  let last: Frame | undefined,
    prev: ReturnType<typeof flow> | undefined,
    best: Frame | undefined,
    top = -1,
    bestIndex = 0;
  for (let i = 0; i < count; i++) {
    const time = (duration * (i + 0.5)) / count;
    signal?.throwIfAborted();
    await seek(video, time, signal);
    signal?.throwIfAborted();
    const frame = measure(context, video);
    const move = flow(last ?? frame, frame);
    const shake = prev
      ? clamp(
          Math.hypot(prev.dx - move.dx, prev.dy - move.dy) / 6 +
            Math.max(0, move.delta - 0.16),
        )
      : 0;
    const exposure = clamp(1 - 4 * (frame.light - 0.49) ** 2);
    const score = Math.round(
      100 *
        (0.32 * Math.sqrt(frame.sharpness) +
          0.25 * exposure +
          0.17 * clamp(frame.contrast * 5) +
          0.16 * (1 - shake) +
          0.1 * (1 - Math.abs(move.motion - 0.32))),
    );
    const point = movingAnchor(last, frame, move);
    moments.push({
      time: round(time),
      score,
      light: round(frame.light),
      sharpness: round(frame.sharpness),
      shake: round(shake),
      motion: round(move.motion),
      direction: move.direction,
      x: point.x,
      y: point.y,
    });
    if (indices.has(i)) {
      const sample = canvas(224, 224);
      sample.drawImage(video, 0, 0, 224, 224);
      anchors.set(i, sample.canvas);
    }
    if (score > top) {
      top = score;
      best = frame;
      bestIndex = i;
      thumb.drawImage(video, 0, 0, 224, 224);
      const side = Math.min(video.videoWidth, video.videoHeight);
      center.drawImage(
        video,
        (video.videoWidth - side) / 2,
        (video.videoHeight - side) / 2,
        side,
        side,
        0,
        0,
        224,
        224,
      );
    }
    last = frame;
    if (i) prev = move;
  }
  const primary = best!;
  const tags = [
    primary.light < 0.32
      ? "Low light"
      : primary.light > 0.68
        ? "High key"
        : primary.rgb[0] > primary.rgb[2] + 10
          ? "Warm"
          : primary.rgb[2] > primary.rgb[0] + 10
            ? "Cool"
            : "Neutral",
    moments.reduce((v, m) => v + m.motion, 0) / count > 0.16
      ? "Dynamic"
      : "Calm",
  ];
  const clip: Clip = {
    id,
    name,
    duration,
    width: video.videoWidth,
    height: video.videoHeight,
    moments,
    score: top,
    tags,
    color: hex(primary.rgb),
  };
  const ml = await model;
  signal?.throwIfAborted();
  const views = new Map<number, View>();
  let subject: string | undefined;
  if (ml)
    try {
      anchors.set(bestIndex, thumb.canvas);
      for (const [i, picture] of anchors) {
        signal?.throwIfAborted();
        views.set(i, await ml.infer(picture));
      }
      const centered = await ml.infer(center.canvas);
      const candidates = [...views.values(), centered];
      // Count distinct temporal samples, keeping crop predictions out of the
      // full-frame coordinate system. Mean embeddings reduce single-frame bias.
      const vector = new Float32Array(256);
      const votes = new Map<string, { count: number; sum: number }>();
      for (const view of candidates) {
        const vote = votes.get(view.label) ?? { count: 0, sum: 0 };
        vote.count++;
        vote.sum += view.confidence;
        votes.set(view.label, vote);
      }
      for (const view of views.values())
        view.vector.forEach((v, i) => (vector[i] += v));
      const norm = Math.hypot(...vector) || 1;
      embeddings.set(
        key(clip),
        vector.map((v) => v / norm),
      );
      if (embeddings.size > 200)
        embeddings.delete(embeddings.keys().next().value!);
      const winner = [...votes.entries()]
        .filter(
          ([, v]) =>
            v.count >= 2 && v.sum >= Math.max(0.55, 0.14 * candidates.length),
        )
        .sort((a, b) => b[1].sum - a[1].sum)[0];
      if (winner && primary.contrast > 0.045) {
        subject = winner[0];
        tags.unshift(subject);
      }
    } catch {
      /* Edge saliency and local motion remain available without model files. */
    }
  signal?.throwIfAborted();
  track(moments, views, subject);
  await seek(video, 0, signal);
  return clip;
}
function palette(frames: Frame[]) {
  const colors: number[][] = [];
  for (const f of frames)
    for (let i = 0; i < f.pixels.length; i += 28)
      colors.push([f.pixels[i], f.pixels[i + 1], f.pixels[i + 2]]);
  const light = (c: number[]) => c[0] + 2 * c[1] + c[2];
  colors.sort((a, b) => light(a) - light(b));
  let centers = [0.05, 0.34, 0.65, 0.95].map(
    (f) => colors[Math.floor(f * colors.length)],
  );
  for (let iter = 0; iter < 5; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const c of colors) {
      let idx = 0,
        min = Infinity;
      centers.forEach((v, i) => {
        const d = (v[0] - c[0]) ** 2 + (v[1] - c[1]) ** 2 + (v[2] - c[2]) ** 2;
        if (d < min) {
          min = d;
          idx = i;
        }
      });
      for (let i = 0; i < 3; i++) sums[idx][i] += c[i];
      sums[idx][3]++;
    }
    centers = sums.map((row, i) =>
      row[3] ? row.slice(0, 3).map((v) => v / row[3]) : centers[i],
    );
  }
  return centers.sort((a, b) => light(a) - light(b)).map(hex);
}
export async function analyzeReference(
  el: HTMLVideoElement | HTMLImageElement,
  signal?: AbortSignal,
): Promise<Style> {
  const ctx = canvas(W, H),
    frames: Frame[] = [];
  let seconds = 0,
    cuts = 0,
    fades = 0,
    flashes = 0;
  if (el instanceof HTMLVideoElement) {
    seconds = Math.min(el.duration, 18);
    if (!Number.isFinite(seconds) || !seconds)
      throw new Error("Cannot read reference duration.");
    el.pause();
    for (let i = 0; i < seconds; i += 0.25) {
      await seek(el, i, signal);
      frames.push(measure(ctx, el));
    }
    let previousCut = -Infinity;
    for (let i = 1; i < frames.length; i++) {
      const last = frames[i - 1],
        f = frames[i],
        next = frames[i + 1];
      // Count a bright pulse or dip once, even though it has two edges.
      const pulse =
        next &&
        f.light > 0.86 &&
        Math.min(f.light - last.light, f.light - next.light) > 0.22;
      const dip =
        next &&
        f.light < 0.09 &&
        Math.min(last.light - f.light, next.light - f.light) > 0.11;
      if (pulse || dip) {
        if (pulse) flashes++;
        else fades++;
        if (i - previousCut >= 2) {
          cuts++;
          previousCut = i;
        }
        i++;
        continue;
      }
      const move = flow(last, f);
      const chroma =
        Math.hypot(...f.rgb.map((v, k) => v - last.rgb[k])) / 441.67;
      // Detect equal-luminance colour edits while discounting steady pans.
      const change =
        move.residual > 0.185 ||
        chroma > 0.24 ||
        (move.residual > 0.095 && chroma > 0.13);
      if (change && i - previousCut >= 2) {
        cuts++;
        previousCut = i;
      }
      if (
        f.light < 0.1 &&
        last.light >= 0.1 &&
        i >= 2 &&
        frames[i - 2].light > last.light + 0.025
      )
        fades++;
    }
    await seek(el, 0, signal);
  } else frames.push(measure(ctx, el));
  const avg = (fn: (f: Frame) => number) =>
    frames.reduce((s, f) => s + fn(f), 0) / frames.length;
  const rows = [0, 1, 2].map((i) => avg((f) => f.rows[i]));
  const placement =
    Math.max(...rows) > 9
      ? (["top", "center", "bottom"] as const)[rows.indexOf(Math.max(...rows))]
      : "bottom";
  return {
    preset: "Reference",
    contrast: Math.round(80 + clamp(avg((f) => f.contrast) * 3.1) * 50),
    warmth: Math.round(
      200 * clamp(0.5 + avg((f) => f.rgb[0] - f.rgb[2]) / 180) - 100,
    ),
    grain: Math.round(35 * clamp(avg((f) => f.noise) * 36)),
    strength: 78,
    pace: seconds
      ? round(Math.max(0.75, Math.min(5, seconds / (1 + cuts))))
      : 2.5,
    font: avg((f) => f.sharpness) > 0.5 ? "Inter" : "Space Grotesk",
    placement,
    palette: palette(frames),
    transition: flashes ? "flash" : fades ? "fade" : "cut",
  };
}
