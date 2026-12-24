import type { Plan, Shot, Framing, FramePose, ShotTone } from "./types.ts";

const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
export const defaultPose: FramePose = { zoom: 1, x: 0.5, y: 0.5 };
export const defaultFraming: Framing = {
  mode: "auto",
  start: defaultPose,
  flip: false,
};
export const defaultTone: ShotTone = { exposure: 0, saturation: 100 };

export function poseAt(shot: Shot, t: number): FramePose {
  const framing = shot.framing ?? defaultFraming;
  if (!framing.end) return framing.start;
  const u = clamp((t - shot.start) / (shot.end - shot.start), 0, 1);
  // Linear pose interpolation keeps the position continuous when a shot is split.
  return {
    zoom: framing.start.zoom * (1 - u) + framing.end.zoom * u,
    x: framing.start.x * (1 - u) + framing.end.x * u,
    y: framing.start.y * (1 - u) + framing.end.y * u,
  };
}

// A source-space crop that never exposes empty pixels. Auto follows the measured
// subject anchor; manual coordinates traverse the legal crop area, not the canvas.
export function cropRect(
  width: number,
  height: number,
  outWidth: number,
  outHeight: number,
  shot: Shot,
  t: number,
  anchor: { x: number; y: number },
) {
  const framing = shot.framing ?? defaultFraming;
  const pose = poseAt(shot, t);
  const scale = Math.max(outWidth / width, outHeight / height) * pose.zoom;
  const sw = Math.min(width, outWidth / scale);
  const sh = Math.min(height, outHeight / scale);
  const x =
    framing.mode === "manual"
      ? (width - sw) * pose.x
      : clamp(anchor.x * width - sw / 2, 0, width - sw);
  const y =
    framing.mode === "manual"
      ? (height - sh) * pose.y
      : clamp(anchor.y * height - sh / 2, 0, height - sh);
  return { x, y, sw, sh, flip: framing.flip };
}

export function editShot(
  p: Plan,
  index: number,
  changes: Pick<Shot, "framing" | "tone">,
): Plan {
  const shot = p.shots[index];
  if (!shot || shot.locked)
    throw Error("Unlock the shot before adjusting its picture.");
  return {
    ...p,
    shots: p.shots.map((s, i) => (i === index ? { ...s, ...changes } : s)),
  };
}

// Move the shot to a target index and rebuild only that continuous interval.
// Music, words and any locked shots outside the interval stay on their clock.
export function canMove(p: Plan, from: number, to: number) {
  return (
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    from !== to &&
    !!p.shots[from] &&
    !!p.shots[to] &&
    !p.shots
      .slice(Math.min(from, to), Math.max(from, to) + 1)
      .some((s) => s.locked)
  );
}

export function moveShot(p: Plan, from: number, to: number): Plan {
  if (!canMove(p, from, to))
    throw Error(
      "Unlock every shot in the affected interval before reordering.",
    );
  const shots = [...p.shots];
  const [picked] = shots.splice(from, 1);
  shots.splice(to, 0, picked);
  const first = Math.min(from, to),
    last = Math.max(from, to);
  let t = p.shots[first].start;
  for (let i = first; i <= last; i++) {
    const s = shots[i];
    const end = i === last ? p.shots[last].end : t + s.end - s.start;
    shots[i] = {
      ...s,
      start: t,
      end,
      reason: "Manual reorder · source timing and shot adjustments preserved.",
    };
    t = end;
  }
  return { ...p, shots };
}
export function rippleReason(p: Plan, index: number): string | undefined {
  const s = p.shots[index];
  if (!s || p.shots.length <= 1 || p.duration - (s.end - s.start) < 0.5)
    return "Keep at least half a second and one shot.";
  if (p.shots.slice(index).some((q) => q.locked))
    return "Unlock this and all later shots before ripple deleting.";
}
export function rippleDelete(p: Plan, index: number): Plan {
  const reason = rippleReason(p, index);
  if (reason) throw Error(reason);
  const removed = p.shots[index],
    dt = removed.end - removed.start;
  const duration = p.duration - dt;
  const shots = p.shots
    .filter((_, i) => i !== index)
    .map((s, i) =>
      i < index ? s : { ...s, start: s.start - dt, end: s.end - dt },
    );
  return {
    ...p,
    shots,
    duration,
    words: p.words
      .filter((w) => w.start < duration - 1e-8)
      .map((w) => ({ ...w, end: Math.min(w.end, duration) })),
  };
}
export function duplicateReason(p: Plan, index: number): string | undefined {
  const s = p.shots[index];
  if (!s || p.shots.length >= 400) return "The shot limit is 400.";
  if (s.locked || p.shots.slice(index + 1).some((q) => q.locked))
    return "Unlock this and later shots before inserting a duplicate.";
  const cap = Math.min(p.music.duration, p.ordered ? 180 : 40);
  if (p.duration + s.end - s.start > cap + 1e-8)
    return "Not enough remaining soundtrack. Shorten the edit first.";
}
export function duplicateShot(p: Plan, index: number): Plan {
  const reason = duplicateReason(p, index);
  if (reason) throw Error(reason);
  const s = p.shots[index],
    dt = s.end - s.start;
  const copy = {
    ...s,
    id: "copy-" + crypto.randomUUID(),
    start: s.end,
    end: s.end + dt,
    locked: false,
    reason: "Duplicated shot · source and adjustments preserved.",
  };
  const shots = [
    ...p.shots.slice(0, index + 1),
    copy,
    ...p.shots
      .slice(index + 1)
      .map((q) => ({ ...q, start: q.start + dt, end: q.end + dt })),
  ];
  return { ...p, shots, duration: p.duration + dt };
}
