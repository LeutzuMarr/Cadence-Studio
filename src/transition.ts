import type { Plan, Shot } from "./types";

export const outputFps = 24;
export const dissolveDuration = 0.24;

// Cut times need not be multiples of the output frame period. Use the same
// strict '< end' comparison as current(), including for floating point cuts.
export function outgoingTime(shot: Shot) {
  let i = Math.floor(shot.end * outputFps);
  if (i / outputFps >= shot.end) i--;
  return Math.max(shot.start, i / outputFps);
}

export function needsHold(p: Plan, s: Shot, t: number) {
  return (
    p.style.transition === "fade" &&
    s.start > 0 &&
    t - s.start < dissolveDuration &&
    !(s.mask?.enabled && s.mask.effect === "matte")
  );
}

export function cutWindow(p: Plan, left: number) {
  const a = p.shots[left],
    b = p.shots[left + 1];
  if (!a || !b) return;
  return {
    start: Math.max(a.start, a.end - 1),
    end: Math.min(b.end, a.end + 1),
  };
}

// A shot selected from the strip should show its own image. Scrubbing
// and stepping still expose every transition frame at its exact film time.
export function shotEntry(p: Plan, s: Shot) {
  const wait =
    s.start === 0
      ? 0
      : p.style.transition === "fade"
        ? dissolveDuration
        : p.style.transition === "flash"
          ? 0.16
          : 0;
  return s.start + Math.min(wait + 0.001, Math.max(0, s.end - s.start - 0.001));
}
