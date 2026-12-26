import { z } from "zod";
import type { Plan } from "./types";
const time = z.number().min(0).max(180.001);
const name = z.string().max(512);
const identifier = z.string().min(1).max(512);
const unique = (values: string[]) => new Set(values).size === values.length;
const pose = z.object({
  zoom: z.number().min(1).max(3),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
const signed = z.number().min(-100).max(100);
const pct = z.number().min(0).max(100);
const mask = z.object({
  enabled: z.boolean(),
  subject: z.boolean(),
  effect: z.enum(["blur", "mono", "black", "dark", "matte"]),
  threshold: z.number().min(5).max(95),
  amount: pct,
  feather: z.number().min(0).max(32),
  frames: z
    .array(
      z.object({
        at: z.number().nonnegative(),
        alpha: z
          .string()
          .length(6144)
          .regex(/^[A-Za-z0-9+/]+$/),
      }),
    )
    .min(1)
    .max(25),
});
const data = z.object({
  grade: z
    .object({
      shadows: signed,
      midtones: signed,
      highlights: signed,
      temperature: signed,
      tint: signed,
      fade: pct,
      vignette: pct,
    })
    .optional(),
  ordered: z.boolean().optional(),
  clips: z
    .array(
      z.object({
        id: z.string().regex(/^v[0-9]+$/),
        name: identifier,
        duration: z.number().positive(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(300),
  music: z.object({ name: identifier }),
  duration: time.min(0.5),
  format: z.enum(["16:9", "9:16", "1:1"]),
  title: name,
  script: z.string().max(5000),
  logline: z.string().max(5000),
  suggestion: z.string().max(5000),
  showTitle: z.boolean(),
  voice: z.boolean(),
  sfx: z.boolean(),
  volume: z.number().min(0).max(1),
  style: z.object({
    photo: z
      .object({
        colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).length(4),
        mix: pct,
      })
      .optional(),
    preset: name,
    contrast: z.number().min(50).max(200),
    warmth: z.number().min(-100).max(100),
    grain: z.number().min(0).max(100),
    strength: z.number().min(0).max(100),
    pace: z.number().min(0.1).max(10),
    font: z.enum(["Space Grotesk", "Inter"]),
    placement: z.enum(["top", "center", "bottom"]),
    palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(25),
    transition: z.enum(["cut", "fade", "flash"]),
  }),
  shots: z
    .array(
      z.object({
        id: identifier,
        clipId: identifier,
        start: time,
        end: time,
        offset: z.number().nonnegative(),
        role: name,
        reason: z.string().max(2000),
        locked: z.boolean(),
        mask: mask.optional(),
        dark: z.boolean().optional(),
        framing: z
          .object({
            mode: z.enum(["auto", "manual"]),
            start: pose,
            end: pose.optional(),
            curve: z
              .tuple([z.number(), z.number()])
              .refine(([a, b]) => a >= 0 && b <= 1 && a <= b)
              .optional(),
            flip: z.boolean(),
          })
          .refine((f) => !f.curve || !!f.end)
          .optional(),
        tone: z
          .object({
            exposure: z.number().min(-1).max(1),
            temperature: signed.optional(),
            tint: signed.optional(),
            saturation: z.number().min(0).max(200),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(400),
  words: z
    .array(
      z.object({
        cueStart: z.boolean().optional(),
        text: name,
        start: time,
        end: time,
      }),
    )
    .max(4000),
});
export async function restore(file: File, p: Plan): Promise<Plan> {
  if (file.size > 5e6)
    throw Error("Choose an edit-plan.json smaller than 5 MB.");
  let input: unknown;
  try {
    input = JSON.parse(await file.text());
  } catch {
    throw Error("This is not valid JSON. Choose an exported edit-plan.json.");
  }
  const parsed = data.safeParse(input);
  if (!parsed.success)
    throw Error("Select an edit plan exported by Cadence Studio.");
  const { clips, music, ...saved } = parsed.data;
  if (
    !unique(clips.map((c) => c.id)) ||
    !unique(clips.map((c) => c.name)) ||
    !unique(saved.shots.map((s) => s.id))
  )
    throw Error("The edit plan contains duplicate source or shot IDs.");
  if (!saved.ordered && saved.duration > 40.001)
    throw Error(
      "Automatic films are limited to 40 seconds. Open an ordered sequence instead.",
    );
  if (music.name !== p.music.name || p.music.duration < saved.duration - 0.001)
    throw Error("Open the original project song first.");
  const shots = saved.shots.map((s, i) => {
    const c = clips.find((c) => c.id === s.clipId),
      src = p.clips.find((x) => x.name === c?.name);
    if (
      !src ||
      !c ||
      Math.abs(c.duration - src.duration) > 0.1 ||
      (c.width !== undefined && c.width !== src.width) ||
      (c.height !== undefined && c.height !== src.height)
    )
      throw Error("Missing original footage. Open the same clips first.");
    if (
      s.mask?.frames.some(
        (f, j, list) =>
          f.at > src.duration + 0.001 || (j > 0 && f.at <= list[j - 1].at),
      ) ||
      s.end <= s.start ||
      Math.abs((saved.shots[i - 1]?.end ?? 0) - s.start) > 0.001 ||
      s.offset + s.end - s.start > src.duration + 0.002
    )
      throw Error("Invalid shot timing.");
    return { ...s, clipId: src.id };
  });
  if (
    Math.abs(shots.at(-1)!.end - saved.duration) > 0.001 ||
    saved.words.some(
      (w, i) =>
        !w.text.trim() ||
        w.start >= w.end ||
        w.end > saved.duration + 0.001 ||
        w.start < (saved.words[i - 1]?.end ?? 0) - 0.001,
    )
  )
    throw Error("Invalid timeline.");
  // A plan may come from an older release without an ordered flag.
  // Treat it as automatic instead of inheriting the import mode.
  return {
    ...p,
    ...saved,
    grade: saved.grade,
    ordered: saved.ordered ?? false,
    shots,
  };
}
