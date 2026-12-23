import type { Plan } from "./types";

export type Finding = { index: number; text: string };
// Descriptive measurements, not an aesthetic rating. Evaluate the selected
// source interval rather than scoring an entire clip or story as "good".
export function reviewPlan(p: Plan) {
  const used = new Set(p.shots.map((s) => s.clipId));
  const tolerance = 0.08;
  let onBeat = 0,
    qualitySum = 0,
    qualityCount = 0;
  const findings: Finding[] = [];
  const beats = p.music.beats;
  for (const [index, shot] of p.shots.entries()) {
    const clip = p.clips.find((c) => c.id === shot.clipId);
    const midpoint = shot.offset + (shot.end - shot.start) / 2;
    const sample = clip?.moments?.reduce(
      (best, m) =>
        Math.abs(m.time - midpoint) < Math.abs(best.time - midpoint) ? m : best,
      clip.moments[0],
    );
    const score = sample?.score ?? clip?.score;
    if (typeof score === "number" && Number.isFinite(score)) {
      qualitySum += score;
      qualityCount++;
    }
    if (index && beats.some((b) => Math.abs(b - shot.start) <= tolerance))
      onBeat++;
    if (shot.end - shot.start < 0.4)
      findings.push({ index, text: "Very short shot · under 0.4s" });
    if (typeof score === "number" && Number.isFinite(score) && score < 55)
      findings.push({
        index,
        text: "Lower sampled quality · " + Math.round(score) + "/100",
      });
    if (index && shot.clipId === p.shots[index - 1].clipId)
      findings.push({ index, text: "Same source as previous shot" });
    if (
      index &&
      !p.ordered &&
      beats.length &&
      !beats.some((b) => Math.abs(b - shot.start) <= tolerance)
    )
      findings.push({ index, text: "Cut away from estimated beat" });
  }
  return {
    cuts: Math.max(0, p.shots.length - 1),
    onBeat,
    beatAvailable: beats.length > 0,
    used: used.size,
    sources: p.clips.length,
    quality: qualityCount ? Math.round(qualitySum / qualityCount) : undefined,
    locked: p.shots.filter((s) => s.locked).length,
    findings,
  };
}
