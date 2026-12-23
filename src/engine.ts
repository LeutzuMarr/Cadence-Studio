import type { Clip, Music, Plan, Shot, Style, Moment } from "./types";
import { similarity } from "./analysis.ts";
export { analyzeClip, analyzeReference } from "./analysis.ts";
export { analyzeMusic } from "./music.ts";

export function preset(name: string): Style {
  const common: Style = {
    preset: "Cinematic",
    contrast: 112,
    warmth: 17,
    grain: 14,
    strength: 68,
    pace: 2.6,
    font: "Space Grotesk",
    placement: "bottom",
    palette: ["#193637", "#9f6846", "#f3c88a", "#f7eee1"],
    transition: "fade",
  };
  switch (name) {
    case "Travel":
      return {
        ...common,
        preset: name,
        contrast: 105,
        warmth: 26,
        grain: 4,
        pace: 1.9,
        transition: "cut",
        palette: ["#145758", "#82a199", "#e8a353", "#f9edcf"],
      };
    case "Energetic":
      return {
        ...common,
        preset: name,
        contrast: 121,
        warmth: 9,
        grain: 5,
        pace: 1.15,
        transition: "flash",
        font: "Inter",
        palette: ["#261742", "#aa644e", "#f2ae28", "#ffedc7"],
      };
    case "Moody":
      return {
        ...common,
        preset: name,
        contrast: 118,
        warmth: -33,
        grain: 27,
        pace: 3.55,
        palette: ["#11202e", "#304c64", "#897969", "#d5d4cb"],
      };
    default:
      return common;
  }
}
type Interval = { start: number; end: number; lock?: Shot };
const finite = (v: number, backup: number) => (Number.isFinite(v) ? v : backup);
const energyAt = (m: Music, t: number) =>
  m.energy[Math.floor((t * m.energy.length) / m.duration)] ?? 0.5;
// Dynamic programming on beat boundaries. Minimize local pacing error
// over an entire unlocked span, including its tail, with a downbeat bonus.
function split(
  start: number,
  end: number,
  m: Music,
  style: Style,
  max: number,
): Interval[] {
  if (end <= start) return [];
  const anchors = [start, ...m.beats.filter((t) => t > start && t < end), end];
  // Retain every possible on-beat cut even when the longest source is
  // shorter than one beat. Interpolate only inside oversized gaps.
  const points = [start];
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1],
      len = anchors[i] - a;
    const steps = Math.ceil(len / max - 1e-8);
    for (let k = 1; k < steps; k++) points.push(a + (len * k) / steps);
    points.push(anchors[i]);
  }
  const cost = [0],
    prev = [-1];
  const min = Math.min(
    0.72,
    max * 0.55,
    ...points
      .slice(1)
      .map((t, i) =>
        t - points[i] >= max * 0.45 && max < 1.2 ? t - points[i] : Infinity,
      ),
  );
  for (let i = 1; i < points.length; i++) {
    cost[i] = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const len = points[i] - points[j];
      if (len > max + 1e-8) break;
      if (len < min - 1e-8 || !Number.isFinite(cost[j])) continue;
      const energy =
        (energyAt(m, points[j]) +
          energyAt(m, points[j] + len * 0.5) * 2 +
          energyAt(m, points[j] + len * 0.85)) /
        4;
      const want = Math.max(
        min,
        Math.min(max, style.pace * (1.55 - 1.17 * energy)),
      );
      const loss =
        (1 - len / want) ** 2 +
        0.028 +
        (m.downbeats.includes(points[j]) ? 0 : 0.036) +
        (m.beats.includes(points[j]) ? 0 : 0.15) -
        (m.sections.some((section) => section.start === points[j]) ? 0.02 : 0);
      if (cost[j] + loss < cost[i]) {
        cost[i] = cost[j] + loss;
        prev[i] = j;
      }
    }
  }
  if (!Number.isFinite(cost.at(-1))) {
    // Sub-beat source clips, tiny leftover gaps, or an incomplete grid.
    const n = Math.ceil((end - start) / max);
    return Array.from({ length: n }, (_, i) => ({
      start: i ? start + (i * (end - start)) / n : start,
      end: i === n - 1 ? end : start + ((i + 1) * (end - start)) / n,
    }));
  }
  const result: Interval[] = [];
  for (let i = points.length - 1; i > 0; i = prev[i])
    result.push({ start: points[prev[i]], end: points[i] });
  return result.reverse();
}
function chooseMoment(
  clip: Clip,
  len: number,
  energy: number,
  role: string,
  prior: Shot[],
) {
  let best = -Infinity,
    offset = 0;
  let chosen = clip.moments[0];
  for (const m of clip.moments) {
    const at = Math.max(0, Math.min(clip.duration - len, m.time - len * 0.5));
    const nearby = clip.moments.filter(
      (f) => f.time >= at && f.time < at + len,
    );
    const average = nearby.length
      ? nearby.reduce((s, f) => s + f.score, 0) / nearby.length
      : m.score;
    const motion =
      role === "Resolve" ? 0 : role === "Hook" ? 0.42 : energy * 0.55;
    // Even with few sources, avoid replaying the same instant whenever
    // a different section of that take is available.
    let overlap = 0;
    for (const s of prior) {
      if (s.clipId !== clip.id) continue;
      const common =
        Math.min(at + len, s.offset + s.end - s.start) - Math.max(at, s.offset);
      overlap += Math.max(0, common / len);
    }
    const worst = nearby.reduce(
      (score, f) => Math.min(score, f.score),
      m.score,
    );
    const score =
      m.score * 0.48 +
      average * 0.4 +
      worst * 0.12 -
      Math.abs(m.motion - motion) * 10 -
      m.shake * 7 -
      Math.min(1, overlap) * (role === "Climax" ? 3 : 26);
    if (score > best) {
      best = score;
      offset = at;
      chosen = m;
    }
  }
  return { offset, m: chosen, score: best };
}
function explanation(m: Moment, role: string, music: Music, t: number) {
  const timing = music.timing;
  const pulse =
    timing === "estimated"
      ? "estimated grid"
      : music.downbeats.includes(t)
        ? "downbeat"
        : music.beats.includes(t)
          ? "beat"
          : "boundary";
  const reasons: Record<string, string> = {
    Hook: "Open with a clear subject",
    Setup: "Give the setting room",
    Rise: "Match the rising pace",
    Climax:
      timing === "estimated"
        ? "Feature the clearest moment"
        : "Feature the hero on the accent",
    Resolve: "Let the last image settle",
  };
  return (
    reasons[role] +
    " · " +
    pulse +
    " at " +
    t.toFixed(2) +
    "s · " +
    m.score +
    "/100 moment" +
    (m.shake < 0.15 ? " · steady" : "") +
    (timing === "adaptive" ? " · tempo tracked" : "")
  );
}
export function direct(
  clips: Clip[],
  music: Music,
  style: Style,
  duration: number,
  locked: Shot[] = [],
): Plan {
  if (
    !clips.length ||
    clips.some(
      (c) =>
        !c.moments.length || !Number.isFinite(c.duration) || c.duration <= 0,
    )
  )
    throw Error("Analyze your footage before directing a cut.");
  if (new Set(clips.map((c) => c.id)).size !== clips.length)
    throw Error("Choose distinct source IDs.");
  const locks = locked
    .filter((s) => s.locked)
    .sort((a, b) => a.start - b.start);
  if (
    new Set(locks.map((q) => q.id)).size !== locks.length ||
    locks.some((q) => ![q.start, q.end, q.offset].every(Number.isFinite))
  )
    throw Error("Invalid locked shot timing or ID.");
  duration = Math.min(
    40,
    music.duration,
    Math.max(finite(duration, music.duration), locks.at(-1)?.end ?? 0),
  );
  if (!(duration > 0 && Number.isFinite(duration)))
    throw Error("Choose a positive film length.");
  const max = Math.max(...clips.map((c) => c.duration));
  const peak =
    music.timing === "estimated"
      ? (music.beats.filter((t) => t <= duration * 0.66).at(-1) ?? 0)
      : music.peak >= 0 && music.peak < duration - 0.65
        ? music.peak
        : (music.beats
            .filter((t) => t < duration - 0.65)
            .sort((a, b) => energyAt(music, b) - energyAt(music, a))[0] ?? 0);
  const hero = clips.reduce((a, b) => (a.score >= b.score ? a : b));
  const intervals: Interval[] = [];
  function free(a: number, b: number) {
    if (peak > a + 0.7 && peak < b - 0.65) {
      intervals.push(...split(a, peak, music, style, max));
      const right = split(peak, b, music, style, max);
      if (right[0].end - peak > hero.duration) {
        const limit = peak + hero.duration;
        const end =
          music.beats.filter((t) => t > peak && t <= limit).at(-1) ?? limit;
        intervals.push(
          { start: peak, end },
          ...split(end, b, music, style, max),
        );
      } else intervals.push(...right);
    } else intervals.push(...split(a, b, music, style, max));
  }
  let cursor = 0;
  for (const lock of locks) {
    const c = clips.find((c) => c.id === lock.clipId);
    if (
      lock.start < cursor ||
      lock.end > duration ||
      lock.end <= lock.start ||
      !c ||
      lock.offset < 0 ||
      lock.offset + (lock.end - lock.start) > c.duration + 0.001
    )
      throw Error("A locked shot no longer fits. Unlock it first.");
    free(cursor, lock.start);
    intervals.push({ start: lock.start, end: lock.end, lock });
    cursor = lock.end;
  }
  free(cursor, duration);
  const used = new Map<string, number>(),
    shots: Shot[] = [];
  const ids = new Set(locks.map((s) => s.id));
  let previous: Clip | undefined;
  // Protect the most effective source window for the climax. Avoid repeating
  // that same footage in the opening, including when there are only two takes.
  const reserved = [...locks];
  const high = intervals.find((v) => v.start <= peak && peak < v.end);
  if (high && !high.lock && hero.duration >= high.end - high.start) {
    const { offset } = chooseMoment(
      hero,
      high.end - high.start,
      energyAt(music, high.start),
      "Climax",
      locks,
    );
    reserved.push({
      id: "hero",
      clipId: hero.id,
      start: high.start,
      end: high.end,
      offset,
      role: "Climax",
      locked: false,
      reason: "",
    });
  }
  let previousMoment: Moment | undefined;
  for (const [i, { start, end, lock }] of intervals.entries()) {
    const climax = peak >= start && peak < end;
    const role = climax
      ? "Climax"
      : i === 0
        ? "Hook"
        : i === intervals.length - 1 || start > peak
          ? "Resolve"
          : start < duration * 0.31
            ? "Setup"
            : "Rise";
    let selected: Shot | undefined = lock,
      best = -Infinity;
    let id = "shot-" + (i + 1);
    while (ids.has(id)) id += "a";
    ids.add(id);
    if (!lock)
      for (const clip of clips) {
        if (clip.duration + 0.000001 < end - start) continue;
        const { offset, m, score } = chooseMoment(
          clip,
          end - start,
          energyAt(music, start),
          role,
          climax
            ? locks
            : [...shots, ...reserved.filter((s) => s.start >= end)],
        );
        const sim = previous ? similarity(clip, previous) : 0;
        const upcoming =
          intervals[i + 1]?.lock?.clipId ??
          (intervals[i + 1]?.start === peak ? hero.id : null);
        const reserveHero =
          clip === hero && start < peak && clips.length >= 3 ? 14 : 0;
        const value =
          score +
          // Continue a moving subject across cuts when there is a close
          // alternative. Stronger footage always outweighs this small cue.
          (previousMoment &&
          m.motion > 0.12 &&
          previousMoment.motion > 0.12 &&
          m.direction !== "Still" &&
          m.direction === previousMoment.direction
            ? 4
            : 0) -
          reserveHero -
          (used.get(clip.id) ?? 0) * 12 -
          Math.max(0, sim - 0.65) * 42 -
          (previous?.id === clip.id ? 100 : 0) -
          (upcoming === clip.id ? 90 : 0) +
          (climax && clip === hero ? 10000 : 0);
        if (value > best) {
          best = value;
          selected = {
            id,
            clipId: clip.id,
            start,
            end,
            offset,
            role,
            locked: false,
            reason:
              explanation(m, role, music, start) +
              (previousMoment &&
              previousMoment.motion > 0.12 &&
              m.motion > 0.12 &&
              m.direction !== "Still" &&
              previousMoment.direction === m.direction
                ? " · follows motion " + m.direction.toLowerCase()
                : "") +
              " · source " +
              offset.toFixed(2) +
              "s",
          };
        }
      }
    if (!selected) throw Error("No source clip fits this cut.");
    shots.push({ ...selected });
    used.set(selected.clipId, (used.get(selected.clipId) ?? 0) + 1);
    previous = clips.find((c) => c.id === selected.clipId);
    const center = selected.offset + (end - start) / 2;
    previousMoment = previous?.moments.reduce((a, b) =>
      Math.abs(a.time - center) <= Math.abs(b.time - center) ? a : b,
    );
  }
  const moving = clips.some((c) => c.tags.includes("Dynamic"));
  const warm =
    clips.filter((c) => c.tags.includes("Warm")).length >= clips.length / 2;
  const baseTitle = warm
    ? "Chasing Light"
    : moving
      ? "In Motion"
      : clips.some((c) => c.tags.includes("Low light"))
        ? "After Hours"
        : "Between Frames";
  const accent = shots.find((s) => s.start <= peak && s.end > peak);
  const common = clips.find(
    (c) =>
      c.tags.length > 2 &&
      clips.filter((b) => b.tags.length > 2 && b.tags[0] === c.tags[0])
        .length >= Math.max(2, clips.length * 0.5),
  )?.tags[0];
  const opening = clips.find((c) => c.id === shots[0].clipId)!;
  const finale = clips.find((c) => c.id === shots.at(-1)?.clipId)!;
  const heroClip = clips.find((c) => c.id === accent?.clipId) ?? hero;
  const subject =
    common ?? (heroClip.tags.length > 2 ? heroClip.tags[0] : undefined);
  const motif = subject?.split(",")[0].trim();
  const air =
    motif && /balloon|airship|airliner|parachute|plane|kite/i.test(motif);
  const water =
    !air &&
    motif &&
    /boat|ship|canoe|coral|seashore|lakeside|pier|breakwater|surf/i.test(motif);
  const subjectTitle = motif?.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const title = air
    ? baseTitle
    : water
      ? "Waterlines"
      : subjectTitle
        ? subjectTitle + " • " + baseTitle
        : baseTitle;
  const openingTone = opening.tags.includes("Low light")
    ? "In low light"
    : opening.tags.includes("Warm")
      ? "In warm light"
      : "In the first frame";
  const ending = finale.tags.includes("Dynamic")
    ? "the final frame carries the movement forward"
    : "the image settles into stillness";
  const logline =
    motif && !air && !water
      ? openingTone +
        ", a " +
        (opening.tags.includes("Dynamic") ? "moving" : "steady") +
        " shot sets up the " +
        motif.toLowerCase() +
        " at " +
        (accent?.start ?? peak).toFixed(1) +
        "s before " +
        ending +
        "."
      : water
        ? "Quiet water gives way to a rush of movement at the musical peak."
        : air
          ? "A journey through the air builds from a quiet opening toward the strongest beat."
          : "A " +
            (warm ? "golden" : moving ? "kinetic" : "quiet") +
            " opening grows into " +
            (moving ? "a rush of movement" : "a moment of stillness") +
            " as the music peaks.";
  const action = heroClip.moments.some((m) => m.motion > 0.19 && m.shake < 0.3);
  const detail = motif ? "the " + motif.toLowerCase() : "your subject";
  const suggestion = !clips.some((c) =>
    c.moments.some((m) => m.light >= 0.25 && m.light < 0.84),
  )
    ? "Record " + detail + " facing soft daylight to recover detail."
    : !clips.some((c) =>
          c.moments.some((m) => m.shake < 0.16 && m.motion < 0.13),
        )
      ? "Brace your camera and hold on " +
        detail +
        " for three seconds to close the film."
      : !action && motif
        ? "Follow " +
          detail +
          " with a slow pan for the peak at " +
          (accent?.start ?? peak).toFixed(1) +
          "s."
        : clips.length < 4
          ? "Film a wide opening and a close-up for contrast."
          : !moving
            ? "Add a moving close-up to lift the chorus."
            : !clips.some((c) => c.tags.includes("Calm"))
              ? "Hold a steady wide shot for the ending."
              : "Record a detail shot to bridge the wide angles.";
  const narration =
    motif && !air && !water
      ? openingTone +
        ", we found our rhythm. The " +
        motif.toLowerCase() +
        " drew us in. " +
        (finale.tags.includes("Dynamic")
          ? "We kept moving."
          : "We stayed a little longer.")
      : water
        ? "We followed the water. Light moved across the surface, and the rhythm pulled us in."
        : air
          ? "First, a line of light. Then color, lifting into the air. For a moment we drifted, and the world below stood still."
          : "It started with " +
            (warm ? "the light." : "a moment.") +
            " " +
            (moving
              ? "We followed the movement."
              : "For a moment, everything slowed down.") +
            " " +
            (accent ? "Then the rhythm took over. " : "") +
            "This is what stayed with us.";
  const phrases = narration.match(/[^.!?]+[.!?]?/g) ?? [narration];
  let script = phrases.shift()!;
  for (const sentence of phrases) {
    if ((script + sentence).trim().split(/\s+/).length > duration * 2.15) break;
    script += sentence;
  }
  if (script.trim().split(/\s+/).length > duration * 2.15)
    script =
      duration < 1
        ? ""
        : baseTitle
            .split(" ")
            .slice(0, Math.floor(duration * 2.15))
            .join(" ") + ".";
  return {
    clips,
    music,
    shots,
    style,
    title,
    logline,
    suggestion,
    duration,
    format: "16:9",
    words: [],
    showTitle: true,
    voice: false,
    sfx: true,
    script,
    volume: 0.77,
  };
}
