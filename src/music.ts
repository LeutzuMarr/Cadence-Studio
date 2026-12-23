import type { Music } from "./types";
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function indexOfMax(data: ArrayLike<number>) {
  let best = 0;
  for (let i = 1; i < data.length; i++) if (data[i] > data[best]) best = i;
  return best;
}
const round = (v: number) => Math.round(v * 1000) / 1000;

type MusicAnalysis = Music & {
  confidence: number;
  timing: "steady" | "adaptive" | "estimated";
};

// A second timing hypothesis follows local attacks when the global phase loses
// support. Scores compare transitions against both the global and preceding
// period. A strong isolated transient cannot move a whole steady grid.
function followPulse(onsets: Float32Array, period: number, grid: number[]) {
  const n = onsets.length;
  const max = onsets[indexOfMax(onsets)] || 1;
  const strength = new Float32Array(n);
  const candidates: number[] = [];
  for (let i = 0; i < n; ++i) {
    if (onsets[i] < (onsets[i - 1] ?? 0) || onsets[i] <= (onsets[i + 1] ?? 0))
      continue;
    const radius = Math.round(period * 0.48);
    let sum = 0,
      left = Math.max(0, i - radius),
      right = Math.min(n, i + radius);
    for (let j = left; j < right; ++j) sum += onsets[j];
    strength[i] = clamp(
      (onsets[i] - (2 * sum) / (right - left)) / (max * 0.22),
    );
    if (strength[i] > 0.12) candidates.push(i);
  }
  function evidence(path: number[]) {
    let total = 0;
    for (const frame of path) {
      let best = 0;
      for (let j = frame - 3; j <= frame + 3; ++j)
        best = Math.max(best, strength[j] || 0);
      total += best;
    }
    return (total / Math.max(1, path.length)) * Math.min(1, path.length / 6);
  }
  const steady = evidence(grid);
  if (steady > 0.84 || candidates.length < 5)
    return { frames: grid, support: steady, adaptive: false };
  // Use dense states to keep counting through missing kicks and quiet gaps.
  const dp = new Float32Array(n),
    parent = new Int32Array(n).fill(-1);
  let end = 0;
  for (let i = 0; i < n; ++i) {
    let score = i < 1.23 * period ? (-0.08 * i) / period : -Infinity;
    for (
      let j = i - Math.ceil(0.77 * period);
      j >= Math.max(0, i - 1.23 * period);
      --j
    ) {
      const dt = i - j;
      const last = parent[j] >= 0 ? j - parent[j] : period;
      const candidate =
        dp[j] -
        5 * ((dt - period) / period) ** 2 -
        8 * ((dt - last) / period) ** 2;
      if (candidate > score) {
        score = candidate;
        parent[i] = j;
      }
    }
    dp[i] = score + strength[i] - 0.07;
    if (i >= n - period * 1.23 && (end < n - period * 1.23 || dp[i] > dp[end]))
      end = i;
  }
  const path: number[] = [];
  for (let i = end; i >= 0; i = parent[i]) path.push(i);
  path.reverse();
  const adjusted = evidence(path);
  return adjusted >= Math.max(0.5, steady + 0.15)
    ? { frames: path, support: adjusted, adaptive: true }
    : { frames: grid, support: steady, adaptive: false };
}

// Half-wave multiband flux at 100 Hz. Include low-frequency hits and high
// transients so a sustained chord alone doesn't set the pulse.
export function analyzeMusic(buffer: AudioBuffer, name: string): MusicAnalysis {
  const data = buffer.getChannelData(0),
    rate = buffer.sampleRate,
    duration = buffer.duration;
  if (
    !Number.isFinite(rate) ||
    rate <= 0 ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    throw Error("Invalid soundtrack length or sample rate.");
  const right =
    buffer.numberOfChannels >= 2 ? buffer.getChannelData(1) : undefined;
  const count = Math.ceil(duration * 100);
  if (!count) throw new Error("Empty soundtrack");
  const flux = new Float32Array(count),
    power = new Float32Array(count);
  let rightLow = 0,
    rightLast = 0,
    low = 0,
    last = 0,
    previous = [0, 0, 0];
  const alpha = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  for (let i = 0; i < count; i++) {
    const end = Math.min(data.length, Math.round(((i + 1) * rate) / 100));
    const bands = [0, 0, 0];
    for (let j = Math.round((i * rate) / 100); j < end; j++) {
      const x = data[j];
      low += alpha * (x - low);
      bands[0] += low * low;
      bands[1] += x * x;
      bands[2] += (x - last) ** 2;
      last = x;
      if (right) {
        const y = right[j];
        rightLow += alpha * (y - rightLow);
        bands[0] += rightLow ** 2;
        bands[1] += y * y;
        bands[2] += (y - rightLast) ** 2;
        rightLast = y;
      }
    }
    power[i] = Math.sqrt(bands[1]);
    for (let j = 0; j < 3; j++) {
      const level = Math.sqrt(bands[j]);
      flux[i] += (j === 2 ? 1.5 : 1) * Math.max(0, level - previous[j]);
      previous[j] = level * 0.65 + previous[j] * 0.35;
    }
  }
  const smooth = flux.map(
    (v, i) =>
      v +
      0.66 * ((flux[i - 1] || 0) + (flux[i + 1] || 0)) +
      0.25 * ((flux[i - 2] || 0) + (flux[i + 2] || 0)),
  );
  function correlation(d: number) {
    let sum = 0;
    for (let i = d; i < count; i++) sum += smooth[i] * smooth[i - d];
    return sum;
  }
  // Accumulate correlation over repeating pulses. Fractional lags can
  // distinguish 128 from 127 BPM when the beat falls between sample bins.
  const corr = Array.from({ length: 710 }, (_, i) => correlation(i));
  let bpm = 120,
    best = 0;
  for (let tempo = 68; tempo <= 184; tempo++) {
    let score = 0;
    for (let k = 1; k <= 8; k++) {
      const d = (6000 * k) / tempo;
      score += corr[Math.round(d)] / Math.sqrt(k);
    }
    score *= 1 - 0.15 * Math.abs(Math.log2(tempo / 116));
    if (score > best) {
      best = score;
      bpm = tempo;
    }
  }
  // Check regular inter-onset intervals for tracks whose tempo drifts
  // enough that a single stationary autocorrelation peak is ambiguous.
  const attacks: number[] = [];
  const gate = smooth[indexOfMax(smooth)] * 0.12;
  for (let i = 0; i < count; i++) {
    if (
      smooth[i] <= gate ||
      smooth[i] < (smooth[i - 1] ?? 0) ||
      smooth[i] <= (smooth[i + 1] ?? 0)
    )
      continue;
    if (i - (attacks.at(-1) ?? -100) < 13) {
      if (smooth[i] > smooth[attacks.at(-1)!]) attacks[attacks.length - 1] = i;
    } else attacks.push(i);
  }
  if (attacks.length > 9) {
    const gaps = attacks.slice(1).map((t, i) => t - attacks[i]);
    const avg = (attacks.at(-1)! - attacks[0]) / gaps.length;
    const guess = Math.round(6000 / avg);
    if (
      guess >= 68 &&
      guess <= 184 &&
      gaps.every((v) => Math.abs(v / avg - 1) < 0.22) &&
      Math.abs(bpm / guess - 1) > 0.035
    )
      bpm = guess;
  }
  const period = 6000 / bpm;
  const phaseScores = Array.from({ length: Math.ceil(period) }, (_, i) => {
    let sum = 0;
    for (let j = i; j < count; j += period) sum += smooth[Math.round(j)] || 0;
    return sum;
  });
  const phase = indexOfMax(phaseScores);
  const beats: number[] = [],
    weights: number[] = [],
    meter = [0, 0, 0, 0];
  let start = phase > period - 3 ? phase - period : phase;
  if (start < 3) start = 0;
  const grid: number[] = [];
  for (let j = start; j < duration * 100; j += period)
    if (Math.round(j) < count) grid.push(Math.round(j));
  const { frames, support, adaptive } = followPulse(smooth, period, grid);
  const confidence = round(clamp(support));
  const timing =
    confidence < 0.32 ? "estimated" : adaptive ? "adaptive" : "steady";
  for (const [k, frame] of frames.entries()) {
    const j = adaptive ? frame : start + k * period;
    if (round(j / 100) >= duration) break;
    const t = frame,
      i = beats.length;
    let onset = 0;
    for (let k = t - 3; k <= t + 3; k++)
      onset = Math.max(onset, smooth[k] || 0);
    weights.push(onset);
    // Meter follows sustained kick energy, not the narrow high-hat transient.
    for (let k = t; k < t + 8; k++) meter[i % 4] += (power[k] || 0) ** 2;
    beats.push(round(j / 100));
  }
  if (!beats.length) {
    beats.push(0);
    weights.push(0);
  }
  const down = indexOfMax(meter);
  const downbeats = beats.filter((_, i) => i % 4 === down);
  const energy = Array.from({ length: Math.ceil(count / 12) }, (_, i) => {
    const center = Math.round(((i + 0.5) * count) / Math.ceil(count / 12));
    let sum = 0,
      n = 0;
    for (
      let j = Math.max(0, center - 18);
      j < Math.min(count, center + 18);
      j++
    ) {
      sum += power[j];
      n++;
    }
    return sum / (n || 1);
  });
  const max = energy[indexOfMax(energy)] || 1;
  energy.forEach((v, i) => (energy[i] = round(clamp(v / max))));
  const maxOnset = weights[indexOfMax(weights)] || 1;
  const accents = beats.map((t, i) => {
    const e = energy[Math.floor((t / duration) * energy.length)] || 0;
    return (
      (0.55 * weights[i]) / maxOnset + 0.39 * e + (i % 4 === down ? 0.06 : 0)
    );
  });
  const peak = best
    ? beats[indexOfMax(accents)]
    : beats[Math.floor(beats.length * 0.66)];
  const sections: Music["sections"] = [];
  const bar = (4 * period) / 100;
  const bars = [
    0,
    ...downbeats.filter((t) => t > bar * 0.55 && duration - t > bar * 0.35),
  ];
  const levels = bars.map((start, i) => {
    const slice = energy.slice(
      Math.floor((start / duration) * energy.length),
      Math.ceil(((bars[i + 1] ?? duration) / duration) * energy.length),
    );
    return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
  });
  const avg = levels.reduce((a, b) => a + b, 0) / levels.length;
  bars.forEach((t, i) => {
    const f = t / duration,
      isPeak = peak >= t && peak < (bars[i + 1] ?? duration);
    const part = isPeak
      ? "Chorus"
      : f < 0.15
        ? "Intro"
        : f >= 0.84
          ? "Outro"
          : levels[i] > avg * 1.08
            ? "Chorus"
            : t < peak
              ? "Build"
              : "Bridge";
    if (sections.at(-1)?.name !== part) sections.push({ name: part, start: t });
  });
  if (timing === "estimated") {
    sections.splice(0, sections.length, { start: 0, name: "Free time" });
  }
  return {
    name,
    confidence,
    timing,
    bpm,
    duration,
    beats,
    downbeats,
    energy,
    sections,
    peak,
  };
}
