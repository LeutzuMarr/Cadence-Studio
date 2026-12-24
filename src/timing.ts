import type { Plan } from "./types.ts";

export type TimingTool = "Slip" | "Slide";
export type Step = "frame" | "quarter" | "beat";

// All deltas are seconds. Slide holds the centre source window fixed and
// changes only the outgoing edge of the left and incoming edge of the right.
export function timingLimits(p: Plan, i: number, tool: TimingTool) {
  const shot = p.shots[i];
  const blocked = (reason: string) => ({ min: 0, max: 0, reason });
  if (!shot || shot.locked) return blocked("Unlock this shot first.");
  const tail = (j: number) => {
    const s = p.shots[j];
    const duration = p.clips.find((c) => c.id === s.clipId)?.duration ?? 0;
    return Math.max(0, duration - s.offset - (s.end - s.start));
  };
  if (tool === "Slip") {
    if (shot.mask)
      return blocked("Remove the subject mask before slipping its source.");
    return { min: -shot.offset, max: tail(i), reason: "" };
  }
  const left = p.shots[i - 1],
    right = p.shots[i + 1];
  if (!left || !right) return blocked("Slide needs a shot on each side.");
  if (left.locked || right.locked)
    return blocked("Unlock both neighbors to slide.");
  const spare = (s: typeof shot) => Math.max(0, s.end - s.start - 0.35);
  const min = -Math.min(spare(left), right.mask ? 0 : right.offset);
  const max = Math.min(spare(right), left.mask ? 0 : tail(i - 1));
  if (!min && !max && (left.mask || right.mask))
    return blocked("Cannot extend a masked neighbor beyond its samples.");
  return { min, max, reason: "" };
}

const eps = 1e-8;
export function timingStep(
  p: Plan,
  i: number,
  tool: TimingTool,
  unit: Step,
  direction: -1 | 1,
) {
  const { min, max, reason } = timingLimits(p, i, tool);
  if (reason) return;
  const start = p.shots[i].start;
  const beat =
    unit !== "beat"
      ? undefined
      : direction === 1
        ? p.music.beats.find((b) => b > start + 0.001)
        : p.music.beats.reduce<number | undefined>(
            (prev, b) => (b < start - 0.001 ? b : prev),
            undefined,
          );
  const dt =
    unit === "beat"
      ? (beat ?? NaN) - start
      : direction * (unit === "frame" ? 1 / 24 : 0.25);
  if (Number.isFinite(dt) && dt >= min - eps && dt <= max + eps)
    return Math.min(max, Math.max(min, dt));
}

export function retime(
  p: Plan,
  i: number,
  tool: TimingTool,
  delta: number,
): Plan {
  const { min, max, reason } = timingLimits(p, i, tool);
  if (
    reason ||
    !Number.isFinite(delta) ||
    delta < min - eps ||
    delta > max + eps
  )
    throw Error(reason || "Not enough footage for this adjustment.");
  const dt = Math.min(max, Math.max(min, delta));
  if (Math.abs(dt) < eps) return p;
  const shots = [...p.shots],
    s = shots[i];
  if (tool === "Slip") {
    const offset = Math.max(0, s.offset + dt);
    shots[i] = {
      ...s,
      offset,
      reason: "Slipped source to " + offset.toFixed(3) + "s · cuts preserved.",
    };
  } else {
    const start = s.start + dt,
      end = s.end + dt;
    const label =
      "Slid shot " +
      (i + 1) +
      " to " +
      start.toFixed(3) +
      "s · film length preserved.";
    const right = shots[i + 1];
    shots[i - 1] = { ...shots[i - 1], end: start, reason: label };
    shots[i] = { ...s, start, end, reason: label };
    shots[i + 1] = {
      ...right,
      start: end,
      offset: Math.max(0, right.offset + dt),
      reason: label,
    };
  }
  return { ...p, shots };
}
