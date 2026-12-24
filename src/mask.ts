import type { Plan, Shot } from "./types";
export const side = 96;
export const effects = {
  blur: "Lens blur",
  mono: "Black & white",
  dark: "Dim",
  black: "Blackout",
  matte: "Matte only",
};
export type MaskFrame = { at: number; alpha: string };
export type SubjectMask = {
  effect: keyof typeof effects;
  subject: boolean;
  amount: number;
  feather: number;
  threshold: number;
  enabled: boolean;
  frames: MaskFrame[];
};
export type MaskTask =
  Pick<SubjectMask, "effect" | "subject"> | "remove" | "invert";
export type Detector = (
  shot: Shot,
  signal: AbortSignal,
  progress: (value: string) => void,
) => Promise<MaskFrame[]>;
export function parseMask(
  input: string,
): { task: MaskTask; shot?: number } | undefined {
  const q = input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[.!?]+$/, "");
  if (
    /\b(?:monochrome|alb-negru)\b/.test(q) &&
    /\b(?:background|subject|fundalul|subiectul|soggetto|sfondo)\b/.test(q)
  )
    return parseMask(q.replace(/monochrome|alb-negru/, "desaturate"));
  if (
    !/\b(mask|masking|matte|mascheaza|masca|maschera|blur|blurred|blureaza|estompeaza|sfoca|isolate|izoleaza|isola|decup[e]aza|cut out|remove the background|desaturate|intuneca|darken)\b/.test(
      q,
    )
  )
    return;
  const target = q.match(
    /\b(?:shot|scene|clip|cadrul|cadru|clipul|scena|inquadratura)\s*#?(\d+)\b/,
  );
  const shot = target ? Number(target[1]) : undefined;
  const text = q
    .replace(target?.[0] ?? "", "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    /\b(not|never|don't|don’t|nu|non|except|fara|without|all|toate|tutti|every)\b|\d/.test(
      text,
    )
  )
    throw Error("Specify a single shot and a positive mask instruction.");
  if (
    /\b(remove|clear|sterge|elimina|rimuovi) (?:the |la )?(?:mask|masca|maschera)\b/.test(
      text,
    )
  )
    return { task: "remove", shot };
  if (/\b(invert|inverseaza|inverti)\b/.test(text))
    return { task: "invert", shot };
  const bg = /\b(background|fundalul|fundal|sfondo)\b/.test(text);
  const fg =
    /\b(subject|foreground|subiectul|subiect|soggetto|prim.plan|person|persoana|persona)\b/.test(
      text,
    );
  if (
    (!bg && !fg) ||
    /\b(face|fata|viso|left|right|stanga|dreapta|second|hair|license plate)\b/.test(
      text,
    )
  )
    throw Error(
      "I can segment the main foreground, not choose specific objects. Try “Mask the subject” or “Blur background”.",
    );
  const isolate = /\b(isolate|izoleaza|isola|decupeaza|cut out|remove)\b/.test(
    text,
  );
  const effect = /\b(matte)\b/.test(text)
    ? "matte"
    : /\b(desaturate|monochrome)\b/.test(text)
      ? "mono"
      : /\b(intuneca|darken)\b/.test(text)
        ? "dark"
        : isolate
          ? "black"
          : "blur";
  const blur = /\b(blur|blurred|blureaza|estompeaza|sfoca)\b/.test(text);
  // A generic mask request keeps the named region sharp.
  const subject =
    effect === "matte"
      ? fg
      : blur ||
          effect === "mono" ||
          effect === "dark" ||
          /\bremove\b/.test(text)
        ? !bg
        : bg;
  return { task: { effect, subject }, shot };
}
export function updateMask(p: Plan, s: Shot, mask?: SubjectMask): Plan {
  if (s.locked) throw Error("Unlock this shot before editing its mask.");
  return { ...p, shots: p.shots.map((q) => (q === s ? { ...q, mask } : q)) };
}
export async function maskEdit(
  p: Plan,
  s: Shot,
  task: MaskTask,
  detect: Detector,
  signal: AbortSignal,
  progress: (v: string) => void,
): Promise<[Plan, string]> {
  if (s.locked) throw Error("Unlock this shot before editing its mask.");
  const name = "Shot " + (p.shots.indexOf(s) + 1);
  if (typeof task === "string") {
    if (!s.mask) throw Error("Create a subject mask first.");
    return [
      updateMask(
        p,
        s,
        task === "remove" ? undefined : { ...s.mask, subject: !s.mask.subject },
      ),
      name + (task === "remove" ? " · Remove mask" : " · Invert mask"),
    ];
  }
  const frames = s.mask?.frames ?? (await detect(s, signal, progress));
  signal.throwIfAborted();
  const mask = {
    amount: task.effect === "black" ? 100 : task.effect === "blur" ? 42 : 75,
    threshold: 50,
    feather: 5,
    ...s.mask,
    ...task,
    enabled: true,
    frames,
  };
  return [
    updateMask(p, s, mask),
    name +
      " · " +
      effects[task.effect] +
      " · " +
      (task.subject ? "subject" : "background") +
      " · " +
      frames.length +
      " AI samples",
  ];
}

// 96×96 source-space alpha samples, two 4-bit values per byte.
export function packAlpha(values: Uint8Array) {
  let bytes = "";
  for (let i = 0; i < side * side; i += 2)
    bytes += String.fromCharCode((values[i] << 4) | values[i + 1]);
  return btoa(bytes);
}
const cache = new WeakMap<MaskFrame, Uint8Array>();
export function unpackAlpha(frame: MaskFrame) {
  let result = cache.get(frame);
  if (result) return result;
  result = new Uint8Array(side * side);
  const data = atob(frame.alpha);
  for (let i = 0; i < data.length; i++) {
    result[i * 2] = data.charCodeAt(i) >> 4;
    result[i * 2 + 1] = data.charCodeAt(i) & 15;
  }
  cache.set(frame, result);
  return result;
}
export function alphaAt(m: SubjectMask, at: number, pixels: Uint8ClampedArray) {
  const frames = m.frames;
  const b = frames.find((f) => f.at >= at) ?? frames.at(-1)!;
  const a = frames[Math.max(0, frames.indexOf(b) - 1)];
  const u = Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at || 1)));
  const x = unpackAlpha(a),
    y = unpackAlpha(b);
  for (let i = 0; i < x.length; i++) {
    const v = (x[i] * (1 - u) + y[i] * u) / 15;
    const alpha = Math.max(0, Math.min(1, 0.5 + (v - m.threshold / 100) * 2));
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = 255;
    pixels[i * 4 + 3] = 255 * (m.subject ? alpha : 1 - alpha);
  }
}
