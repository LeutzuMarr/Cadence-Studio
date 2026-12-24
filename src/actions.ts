import type { Plan, Shot, Style, Clip } from "./types";
import { direct, preset } from "./engine.ts";
import { normalizeEdit } from "./commands.ts";
import { splitMotion } from "./shot.ts";
export const styles = ["Cinematic", "Travel", "Energetic", "Moody"];
export function recut(p: Plan, style: Style, duration = p.duration) {
  const locked = p.shots.filter((s) => s.locked);
  if (locked.some((s) => s.end > duration))
    throw Error("Unlock the shots beyond the new end first.");
  if (p.ordered) {
    if (duration === p.duration) return { ...p, style };
    if (duration > p.duration) throw Error("Use Undo to restore longer takes.");
    return {
      ...p,
      duration,
      style,
      shots: p.shots
        .filter((q) => q.start < duration)
        .map((q) =>
          q.end > duration
            ? { ...q, end: duration, framing: splitMotion(q, duration)[0] }
            : q,
        ),
      words: p.words
        .filter((w) => w.start < duration)
        .map((w) => ({ ...w, end: Math.min(duration, w.end) })),
    };
  }
  const next = direct(p.clips, p.music, style, duration, locked);
  return {
    ...p,
    style,
    shots: next.shots,
    duration: next.duration,
    words: p.words
      .filter((w) => w.start < next.duration)
      .map((w) => ({ ...w, end: Math.min(w.end, next.duration) })),
  };
}
export function swap(p: Plan, s: Shot, clip?: Clip) {
  if (s.locked) throw Error("Unlock this shot before replacing it.");
  const span = s.end - s.start;
  const choices = p.clips.filter(
    (c) => c.id !== s.clipId && c.duration >= span - 0.001,
  );
  const sharp = (c: Clip) => Math.max(...c.moments.map((m) => m.sharpness));
  const c = clip ?? choices.sort((a, b) => sharp(b) - sharp(a))[0];
  if (!c || !choices.includes(c))
    throw Error(
      "Choose a different clip at least " + span.toFixed(2) + "s long.",
    );
  const moment = c.moments.reduce((a, b) =>
    (clip ? a.score > b.score : a.sharpness > b.sharpness) ? a : b,
  );
  const offset = Math.max(
    0,
    Math.min(c.duration - span, moment.time - span / 2),
  );
  return {
    ...p,
    shots: p.shots.map((q) =>
      q === s
        ? {
            ...s,
            clipId: c.id,
            mask: undefined,
            offset,
            reason:
              (clip ? "Manual selection." : "Sharpest available alternative.") +
              " Centered near " +
              moment.time.toFixed(1) +
              "s in " +
              c.name +
              ".",
          }
        : q,
    ),
  };
}
export function command(p: Plan, text: string, shot: Shot): [Plan, string] {
  const q = normalizeEdit(text),
    l = q.toLowerCase(),
    m = /^(?:(?:add|set|change|put) )?(?:a )?(caption|title|text)\b/i.test(q)
      ? null
      : l.match(/(?:shot|scene)\s*#?(\d+)/);
  const s = m ? p.shots[Number(m[1]) - 1] : shot;
  if (!s) throw Error("Choose a shot from 1 to " + p.shots.length + ".");
  const volume = l.match(/^set music volume to (\d+(?:\.\d+)?)%$/);
  if (volume) {
    const pct = Number(volume[1]);
    if (!Number.isFinite(pct) || pct > 100)
      throw Error("Music volume must be between 0 and 100%.");
    return [
      { ...p, volume: pct / 100 },
      `Music level ${Math.round(p.volume * 100)}% → ${pct}%`,
    ];
  }
  const format = l.match(/^format (16:9|9:16|1:1)$/);
  if (format)
    return [
      { ...p, format: format[1] as Plan["format"] },
      `Reframe ${p.format} → ${format[1]}`,
    ];
  const caption = q.match(
    /(?:caption|text|title)\s*(?:that says|saying|:|to)?\s+(.+)/i,
  );
  if (caption) {
    const label = caption[1].replace(/^["“]|["”]$/g, "").trim();
    if (!label) throw Error("Add text after the command.");
    if (/^(?:(?:add|set|change|put) )?(?:a )?title/i.test(q))
      return [
        { ...p, title: label, showTitle: true },
        "Updated the opening title.",
      ];
    const parts = label.split(/\s+/),
      dt = (s.end - s.start) / parts.length;
    const kept = p.words.filter((w) => w.end <= s.start || w.start >= s.end);
    if (kept.length + parts.length > 4000)
      throw Error("Keep at most 4,000 caption words.");
    return [
      {
        ...p,
        words: [
          ...kept,
          ...parts.map((text, i) => ({
            text,
            start: s.start + i * dt,
            end: s.start + (i + 1) * dt,
          })),
        ].sort((a, b) => a.start - b.start),
      },
      "Timed " +
        parts.length +
        " words across shot " +
        (p.shots.indexOf(s) + 1) +
        ".",
    ];
  }
  if (/swap|replace|sharper/.test(l))
    return [
      swap(p, s),
      "Replaced shot " +
        (p.shots.indexOf(s) + 1) +
        " using measured sharpness.",
    ];
  if (/\b(?:un)?lock\b/.test(l))
    return [
      {
        ...p,
        shots: p.shots.map((x) =>
          x === s ? { ...x, locked: !l.includes("unlock") } : x,
        ),
      },
      "Updated the shot lock.",
    ];
  const trim = l.match(/(?:cut|trim|remove|shorten by)\s+([0-9.]+)\s*s/);
  if (trim) {
    const d = p.duration - Number(trim[1]);
    if (!(d >= 2 && d < p.duration)) throw Error("Keep at least two seconds.");
    return [
      recut(p, p.style, d),
      "Rebuilt the edit for " + d.toFixed(1) + " seconds.",
    ];
  }
  if (/intro|opening/.test(l) && /dark|mood/.test(l))
    return [
      {
        ...p,
        shots: p.shots.map((x) =>
          !x.locked && x.start < Math.min(4, p.duration * 0.18)
            ? { ...x, dark: true }
            : x,
        ),
      },
      "Lowered unlocked opening shots’ brightness by 35%.",
    ];
  if (/fast|quicker/.test(l) && /chorus|drop/.test(l)) {
    let count = 0;
    const shots = p.shots.flatMap((x) => {
      const b = p.music.beats
        .filter((t) => t >= x.start + 0.35 && t <= x.end - 0.35)
        .sort(
          (a, b) =>
            Math.abs(a - (x.start + x.end) / 2) -
            Math.abs(b - (x.start + x.end) / 2),
        )[0];
      const inPeak =
        Math.abs(x.start - p.music.peak) < 3 ||
        p.music.sections.filter((z) => z.start <= x.start).at(-1)?.name ===
          "Chorus";
      if (!inPeak || x.locked || b === undefined) return [x];
      const next = p.clips
        .filter((c) => c.id !== x.clipId && c.duration >= x.end - b)
        .sort((a, b) => b.score - a.score)[0];
      if (!next) return [x];
      count++;
      return [
        {
          ...x,
          end: b,
          ...(x.framing?.end ? { framing: splitMotion(x, b)[0] } : {}),
        },
        {
          ...x,
          framing: undefined,
          tone: undefined,
          start: b,
          id: "beat-" + crypto.randomUUID(),
          clipId: next.id,
          mask: undefined,
          offset: 0,
          reason: "Added a beat cut in the peak section.",
        },
      ];
    });
    if (shots.length > 400) throw Error("The shot limit is 400.");
    if (!count)
      throw Error("No more unlocked beats with room for a cut near the peak.");
    return [{ ...p, shots }, "Added " + count + " cuts around the music peak."];
  }
  const style = styles.find((v) => l.includes(v.toLowerCase()));
  if (style)
    return [
      recut(p, preset(style)),
      "Re-cut with " + style + " pacing and grade.",
    ];
  throw Error(
    "Try “Cut 4 seconds”, “Replace shot 2”, “Add caption: Hello” or “Make the intro darker”.",
  );
}

// A continuous assembly for presentations and other projects with a fixed script.
export function assemble(
  p: Plan,
  duration = Math.min(
    180,
    p.music.duration,
    p.clips.reduce((a, c) => a + c.duration, 0),
  ),
) {
  const shots: Shot[] = [];
  let start = 0;
  for (const c of p.clips) {
    if (start >= duration - 0.001) break;
    const end = Math.min(duration, start + c.duration);
    shots.push({
      id: "take" + shots.length,
      clipId: c.id,
      start,
      end,
      offset: 0,
      role: "Take",
      locked: false,
      reason: "Original input order · " + c.name + " from the beginning.",
    });
    start = end;
  }
  return {
    ...p,
    duration: start,
    shots,
    ordered: true,
    style: {
      ...p.style,
      preset: "Original",
      strength: 0,
      transition: "cut" as const,
    },
    title: "My sequence",
    showTitle: false,
    sfx: false,
    logline: "A sequence of " + shots.length + " takes in source order.",
    suggestion: "Change the look without moving your cuts.",
  };
}

// Resolve the nearest legal boundary without changing the source frames.
export function splitPoint(p: Plan, s: Shot, t: number, snap = true) {
  if (s.locked || p.shots.length >= 400 || t < s.start || t >= s.end) return;
  const safe = (n: number) => n - s.start >= 0.35 && s.end - n >= 0.35;
  if (!snap) return safe(t) ? t : undefined;
  return p.music.beats
    .filter(safe)
    .sort((a, b) => Math.abs(t - a) - Math.abs(t - b))[0];
}
export function splitShot(p: Plan, s: Shot, t: number, snap = true): Plan {
  const cut = splitPoint(p, s, t, snap);
  if (cut === undefined || !p.shots.includes(s))
    throw Error("Choose an unlocked shot with room on both sides of the cut.");
  const reason =
    (snap ? "Manual beat cut" : "Manual split") +
    " at " +
    cut.toFixed(2) +
    "s. Source timing preserved.";
  const [firstFraming, secondFraming] = splitMotion(s, cut);
  const other = {
    ...s,
    ...(secondFraming ? { framing: secondFraming } : {}),
    start: cut,
    offset: s.offset + (cut - s.start),
    id: "manual-" + crypto.randomUUID(),
    reason,
    role: "Detail",
  };
  return {
    ...p,
    shots: p.shots.flatMap((q) =>
      q === s
        ? [
            {
              ...q,
              end: cut,
              reason,
              ...(firstFraming ? { framing: firstFraming } : {}),
            },
            other,
          ]
        : [q],
    ),
  };
}

// Roll an existing cut: the movie length, downstream cuts, captions and
// right-hand source out-point remain unchanged. Both adjacent shots must be
// unlocked and have enough actual media to reach the new boundary.
export function cutBounds(p: Plan, index: number) {
  const left = p.shots[index],
    right = p.shots[index + 1];
  if (!left || !right || left.locked || right.locked) return;
  const clip = p.clips.find((c) => c.id === left.clipId);
  if (!clip) return;
  const min = Math.max(
    left.start + Math.min(0.35, left.end - left.start),
    right.mask ? right.start : right.start - right.offset,
  );
  const max = Math.min(
    right.end - Math.min(0.35, right.end - right.start),
    left.mask ? left.end : left.start + clip.duration - left.offset,
  );
  if (max - min < 0.001) return;
  return { min, max, at: left.end };
}
export function nextCut(
  p: Plan,
  index: number,
  direction: -1 | 1,
  snap: boolean,
) {
  const bounds = cutBounds(p, index);
  if (!bounds) return;
  const { min, max, at } = bounds;
  const valid = (t: number) =>
    t >= min - 1e-8 && t <= max + 1e-8 && direction * (t - at) > 0.001;
  const target = snap
    ? p.music.beats.filter(valid).sort((a, b) => direction * (a - b))[0]
    : Math.max(min, Math.min(max, at + direction * 0.1));
  return target !== undefined && valid(target) ? target : undefined;
}
export function rollCut(p: Plan, index: number, at: number): Plan {
  const bounds = cutBounds(p, index);
  if (
    !bounds ||
    !Number.isFinite(at) ||
    at < bounds.min - 1e-8 ||
    at > bounds.max + 1e-8
  )
    throw Error(
      "Unlock both shots and keep the cut within available source footage.",
    );
  if (Math.abs(bounds.at - at) < 0.001) return p;
  const reason =
    "Manual roll edit at " + at.toFixed(2) + "s · downstream timing preserved.";
  return {
    ...p,
    shots: p.shots.map((s, i) =>
      i === index
        ? { ...s, end: at, reason }
        : i === index + 1
          ? {
              ...s,
              start: at,
              offset: Math.max(0, s.offset + at - bounds.at),
              reason,
            }
          : s,
    ),
  };
}
