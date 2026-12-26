import type { Plan, Shot, ShotTone, PhotoLook } from "./types";
export const neutral = {
  shadows: 0,
  midtones: 0,
  highlights: 0,
  temperature: 0,
  tint: 0,
  fade: 0,
  vignette: 0,
};
export type Grade = typeof neutral;
export const looks = {
  Neutral: neutral,
  Amber: {
    ...neutral,
    shadows: -10,
    midtones: 6,
    highlights: -9,
    temperature: 30,
    tint: 5,
    vignette: 17,
  },
  Coastal: {
    ...neutral,
    shadows: -12,
    highlights: 7,
    temperature: -23,
    tint: -8,
    fade: 9,
  },
  Film: {
    ...neutral,
    shadows: -20,
    midtones: 7,
    highlights: -18,
    temperature: 12,
    fade: 23,
    vignette: 24,
  },
};
export function curves(grade: Grade) {
  const { shadows, midtones, highlights, temperature, tint, fade } = grade;
  return [
    temperature * 0.45 + tint * 0.12,
    -tint * 0.34,
    -temperature * 0.45 + tint * 0.12,
  ].map((bias) => {
    const values = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const u = i / 255;
      const delta =
        0.58 *
        (shadows * (1 - u) ** 2 +
          midtones * 4 * u * (1 - u) +
          highlights * u * u);
      values[i] =
        (i + delta + bias * (0.4 + 2.4 * u * (1 - u))) * (1 - fade * 0.002) +
        fade * 0.51;
    }
    return values;
  });
}
// Combine shot offsets with the film look in one cached LUT / pixel pass.
const combined = new WeakMap<ShotTone, { base: Grade; value: Grade }>();
export function shotGrade(tone: ShotTone, base: Grade = neutral): Grade {
  if (!tone.temperature && !tone.tint) return base;
  const cached = combined.get(tone);
  if (cached?.base === base) return cached.value;
  const add = (a: number, b = 0) => Math.max(-100, Math.min(100, a + b));
  const value = {
    ...base,
    temperature: add(base.temperature, tone.temperature),
    tint: add(base.tint, tone.tint),
  };
  combined.set(tone, { base, value });
  return value;
}
const tables = new WeakMap<Grade, ReturnType<typeof curves>>();
// Four luminance-ordered k-means clusters form a smooth chroma ramp.
// Preserve source detail while borrowing some of the reference contrast.
const ramps = new WeakMap<PhotoLook, Float32Array>();
export function photoRamp(photo: PhotoLook) {
  const hit = ramps.get(photo);
  if (hit) return hit;
  const rgb = photo.colors.map((c) =>
    [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)),
  );
  const out = new Float32Array(768);
  for (let y = 0; y < 256; y++) {
    const x = (y * 3) / 255,
      lo = Math.min(2, Math.floor(x)),
      f = x - lo;
    const c = rgb[lo].map((v, j) => v + (rgb[lo + 1][j] - v) * f);
    const l = (54 * c[0] + 183 * c[1] + 19 * c[2]) / 256;
    for (let j = 0; j < 3; j++)
      out[3 * y + j] = y + 0.24 * (l - y) + 1.08 * (c[j] - l);
  }
  ramps.set(photo, out);
  return out;
}
export function paintGrade(
  g: CanvasRenderingContext2D,
  grade: Grade,
  photo?: PhotoLook,
) {
  const { width: w, height: h } = g.canvas;
  const ramp = photo?.mix ? photoRamp(photo) : undefined;
  const amount = (photo?.mix ?? 0) * 0.0085;
  if (ramp || Object.entries(grade).some(([k, v]) => k !== "vignette" && v)) {
    const map = tables.get(grade) ?? curves(grade);
    tables.set(grade, map);
    const [r, green, b] = map;
    const frame = g.getImageData(0, 0, w, h),
      d = frame.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = r[d[i]];
      d[i + 1] = green[d[i + 1]];
      d[i + 2] = b[d[i + 2]];
      if (ramp) {
        const j = 3 * ((54 * d[i] + 183 * d[i + 1] + 19 * d[i + 2]) >> 8);
        d[i] += amount * (ramp[j] - d[i]);
        d[i + 1] += amount * (ramp[j + 1] - d[i + 1]);
        d[i + 2] += amount * (ramp[j + 2] - d[i + 2]);
      }
    }
    g.putImageData(frame, 0, 0);
  }
  if (grade.vignette) {
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(w / 2, h / 2);
    const shade = g.createRadialGradient(0, 0, 0.35, 0, 0, 1.42);
    shade.addColorStop(0, "#0000");
    shade.addColorStop(1, "rgba(0,0,0," + grade.vignette / 100 + ")");
    g.fillStyle = shade;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
}
function light(p: Plan, s: Shot) {
  const all = p.clips.find((c) => c.id === s.clipId)!.moments;
  const samples = all.filter(
    (m) => m.time >= s.offset && m.time <= s.offset + s.end - s.start,
  );
  const values = (samples.length ? samples : all)
    .map((m) => m.light)
    .sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] || 0.01;
}
export function balance(p: Plan) {
  const measured = p.shots.map((s) => light(p, s)),
    sorted = [...measured].sort((a, b) => a - b);
  const target = Math.max(
    0.34,
    Math.min(0.62, sorted[Math.floor(sorted.length / 2)]),
  );
  return {
    ...p,
    shots: p.shots.map((s, i) =>
      s.locked
        ? s
        : {
            ...s,
            tone: {
              ...s.tone,
              saturation: s.tone?.saturation ?? 100,
              exposure:
                Math.round(
                  100 *
                    Math.max(
                      -0.55,
                      Math.min(0.55, 0.65 * Math.log2(target / measured[i])),
                    ),
                ) / 100,
            },
          },
    ),
  };
}
