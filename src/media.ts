import { needsHold, outgoingTime, dissolveDuration } from "./transition";
import { paintGrade, shotGrade } from "./grade";
import { paintMask } from "./maskPaint";
import type { Plan, Shot } from "./types";
import { cropRect, defaultTone } from "./shot";
export type Media = { video: HTMLVideoElement; thumb: string; url: string };
export type Assets = Record<string, Media>;
let ctx: AudioContext;
export function audio() {
  if (!ctx || ctx.state === "closed") ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
export function event(
  el: HTMLMediaElement,
  name: string,
  timeout = 14000,
  signal?: AbortSignal,
) {
  return new Promise<void>((ok, fail) => {
    const cleanup = () => {
      clearTimeout(timer);
      el.removeEventListener(name, done);
      el.removeEventListener("error", done);
      signal?.removeEventListener("abort", abort);
    };
    const abort = () => {
      cleanup();
      fail(new DOMException("Media seek cancelled", "AbortError"));
    };
    const done = (e?: Event) => {
      cleanup();
      e?.type === name
        ? ok()
        : fail(
            Error(
              "Cannot decode media. Try WebM or H.264 MP4 and a WAV or MP3 track.",
            ),
          );
    };
    const timer = setTimeout(done, timeout);
    el.addEventListener(name, done);
    el.addEventListener("error", done);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
export async function video(url: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  const loaded = event(v, "loadeddata", 14000, signal);
  v.src = url;
  try {
    await loaded;
    if (!Number.isFinite(v.duration)) {
      const end = event(v, "seeked", 14000, signal);
      v.currentTime = 1e9;
      await end;
      await seek(v, 0, signal);
    }
    if (!Number.isFinite(v.duration) || v.duration < 0.45 || !v.videoWidth)
      throw Error("Use video clips at least half a second long.");
    return v;
  } catch (e) {
    v.removeAttribute("src");
    v.load();
    throw e;
  }
}
export async function seek(
  v: HTMLVideoElement,
  t: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  // Keep the final decoded frame reachable, including 25–60 fps footage.
  const pos = Math.max(0, Math.min(v.duration - 0.0001, t));
  if (
    Math.abs(v.currentTime - pos) < 0.000001 &&
    !v.seeking &&
    v.readyState >= 2
  )
    return;
  const ready = event(v, "seeked", 14000, signal);
  v.currentTime = pos;
  await ready;
}
export function thumb(v: HTMLVideoElement) {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = Math.round((320 * v.videoHeight) / v.videoWidth);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.84);
}
export function release(assets: Assets) {
  Object.values(assets).forEach(({ video: v, url }) => {
    v.pause();
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  });
}
export function current(p: Plan, t: number) {
  return p.shots.find((s) => t < s.end) ?? p.shots.at(-1)!;
}
export function size(c: HTMLCanvasElement, p: Plan) {
  const [w, h] =
    p.format === "16:9"
      ? [1280, 720]
      : p.format === "1:1"
        ? [720, 720]
        : [720, 1280];
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}
const clamp = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));
let grain: HTMLCanvasElement;
function texture() {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 192;
  const g = grain.getContext("2d")!,
    d = g.createImageData(192, 192);
  // Same grain plate in preview, cover and rendering, even across sessions.
  let seed = 0x5ca1ab1e;
  for (let i = 0; i < d.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = seed >>> 24;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return grain;
}
// Tristimulus values here are display RGB, intended for creative SDR previews.
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const average = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;
function tint(
  g: CanvasRenderingContext2D,
  palette: string[],
  source: string,
  amount: number,
) {
  if (!palette.length) return;
  const colors = palette.map(rgb);
  const cast = rgb(source);
  // Limit neutralization to small offsets. A dominant sky should not be turned gray.
  const neutral = average(cast);
  const offset = cast.map((a) => clamp(-14, 14, (neutral - a) * 0.22));
  function tone(a: number[], b: number[], mid: number) {
    const c = a.map((v, i) => 0.7 * v + 0.3 * b[i]);
    const l = average(c);
    return (
      "rgb(" +
      c
        .map((v, i) => Math.round(clamp(0, 255, mid + v - l + offset[i])))
        .join(",") +
      ")"
    );
  }
  // Screen deposits the most colour in shadows, multiply in highlights.
  const n = colors.length;
  g.globalCompositeOperation = "screen";
  g.globalAlpha = amount * 0.22;
  g.fillStyle = tone(colors[0], colors[Math.floor((n - 1) / 3)], 24);
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = tone(colors[n - 1], colors[Math.ceil((2 * (n - 1)) / 3)], 238);
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}
// Keep only the most recent outgoing picture per source library, across undo history.
// Resolve this *before* seeking the incoming shot. Both can use one decoder.
const holds = new WeakMap<
  Assets,
  { plan: Plan; shot: Shot; image: HTMLCanvasElement }
>();
export async function transitionFrame(
  p: Plan,
  assets: Assets,
  incoming: Shot,
  t: number,
  signal: AbortSignal,
) {
  if (!needsHold(p, incoming, t)) return;
  const shot = p.shots[p.shots.indexOf(incoming) - 1];
  if (!shot) return;
  const cached = holds.get(assets);
  if (cached?.plan === p && cached.shot === shot) return cached.image;
  const at = outgoingTime(shot);
  const video = assets[shot.clipId].video;
  await seek(video, shot.offset + at - shot.start, signal);
  signal.throwIfAborted();
  const image = document.createElement("canvas");
  paint(image, { ...p, showTitle: false, words: [] }, video, at, shot);
  holds.set(assets, { plan: p, shot, image });
  return image;
}

export function paint(
  c: HTMLCanvasElement,
  p: Plan,
  v: HTMLVideoElement,
  t: number,
  s: Shot,
  raw = false,
  cover = "",
  previous?: HTMLCanvasElement,
  capture?: HTMLCanvasElement,
) {
  size(c, p);
  const g = c.getContext("2d")!,
    w = c.width,
    h = c.height,
    style = p.style,
    clip = p.clips.find((a) => a.id === s.clipId)!;
  const mt = s.offset + t - s.start;
  const moments = clip.moments,
    b = moments.find((m) => m.time >= mt) ?? moments.at(-1)!,
    a = moments[Math.max(0, moments.indexOf(b) - 1)];
  const u = clamp(0, 1, (mt - a.time) / (b.time - a.time || 1));
  const k = u * u * (3 - 2 * u);
  const crop = cropRect(v.videoWidth, v.videoHeight, w, h, s, t, {
    x: a.x * (1 - k) + b.x * k,
    y: a.y * (1 - k) + b.y * k,
  });
  const tone = raw ? defaultTone : (s.tone ?? defaultTone);
  const strength = raw ? 0 : style.strength * 0.01;
  g.save();
  // One robust exposure baseline per shot prevents abrupt brightness changes
  // at sample boundaries. A small interpolated term follows gradual changes.
  const samples = moments
    .filter((m) => m.time >= s.offset && m.time <= s.offset + s.end - s.start)
    .map((m) => m.light)
    .sort((a, b) => a - b);
  const median = samples.length
    ? (samples[Math.floor(samples.length / 2)] +
        samples[Math.floor((samples.length - 1) / 2)]) /
      2
    : (a.light + b.light) / 2;
  const light = 0.8 * median + 0.2 * (a.light * (1 - k) + b.light * k);
  const bright =
    (1 + clamp(-0.15, 0.21, (0.48 - light) * 0.56) * strength) *
    (s.dark && !raw ? 0.65 : 1) *
    Math.pow(2, tone.exposure);
  if (
    !raw &&
    (strength || s.dark || tone.exposure !== 0 || tone.saturation !== 100)
  )
    g.filter =
      "contrast(" +
      (100 + (style.contrast - 100) * strength) +
      "%) brightness(" +
      bright +
      ") saturate(" +
      ((100 + strength * 9) * tone.saturation) / 100 +
      "%)";
  g.save();
  if (crop.flip) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  g.drawImage(v, crop.x, crop.y, crop.sw, crop.sh, 0, 0, w, h);
  g.restore();
  g.filter = "none";
  if (strength) {
    g.globalAlpha = strength * Math.abs(style.warmth) * 0.0023;
    g.fillStyle = style.warmth > 0 ? "#ff922f" : "#266cba";
    g.fillRect(0, 0, w, h);
    tint(g, style.palette, clip.color, strength);
    if (style.grain) {
      g.globalCompositeOperation = "overlay";
      g.globalAlpha = strength * style.grain * 0.0015;
      g.fillStyle = g.createPattern(texture(), "repeat")!;
      const frame = Math.floor(24 * t);
      g.translate(-((frame * 53) % 192), -((frame * 37) % 192));
      g.fillRect(0, 0, w + 192, h + 192);
    }
  }
  g.restore();
  if (raw) return;
  if (p.grade || tone.temperature || tone.tint || style.photo?.mix)
    paintGrade(g, shotGrade(tone, p.grade), style.photo);
  if (s.mask?.enabled) {
    paintMask(g, s.mask, mt, crop, v);
  }
  // Real-time playback holds a recent clean picture. Text belongs to the
  // current film time only, even when dissolving from the preceding shot.
  if (capture) {
    size(capture, p);
    capture.getContext("2d")!.drawImage(c, 0, 0);
  }
  if (s.mask?.enabled && s.mask.effect === "matte") return;
  const dt = t - s.start;
  if (s.start && dt < dissolveDuration && !cover) {
    g.save();
    if (style.transition === "flash") {
      g.globalAlpha = 0.6 * Math.max(0, 1 - dt / 0.16);
      g.fillStyle = "white";
      g.fillRect(0, 0, w, h);
    }
    if (style.transition === "fade" && previous) {
      g.globalAlpha = clamp(0, 1, 1 - dt / dissolveDuration);
      g.drawImage(previous, 0, 0);
    }
    g.restore();
  }
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  const font =
    '"' + style.font.replace(" Variable", "") + ' Variable", sans-serif';
  const label =
    cover || (p.showTitle && t < Math.min(p.duration, 2.6) ? p.title : "");
  if (label) {
    g.globalAlpha = cover ? 1 : clamp(0, 1, (2.6 - t) * 4);
    g.fillStyle = "#0c0b091f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fffdf6";
    g.shadowColor = "#161511a0";
    g.shadowBlur = 15;
    let fs = Math.min(w * 0.099, 94);
    do {
      g.font = "700 " + fs + "px " + font;
      fs -= 2;
    } while (g.measureText(label).width > w * 0.88 && fs > 18);
    g.fillText(label, w / 2, h * 0.49, w * 0.88);
    g.globalAlpha = 1;
  }
  if (!cover) {
    const i = p.words.findIndex((q) => t >= q.start && t < q.end);
    if (i >= 0) {
      const group = p.words.slice(
        Math.floor(i / 4) * 4,
        Math.floor(i / 4) * 4 + 4,
      );
      const cy =
        style.placement === "top"
          ? h * 0.16
          : style.placement === "center"
            ? h * (label ? 0.68 : 0.53)
            : h * 0.82;
      let fs = w > h ? 46 : 42,
        tw = 0;
      do {
        g.font = "700 " + fs + "px " + font;
        tw = g.measureText(group.map((q) => q.text).join(" ")).width;
        fs--;
      } while (tw > w * 0.88 && fs > 12);
      g.translate(w / 2, cy);
      g.scale(Math.min(1, (w * 0.89) / tw), 1);
      g.textAlign = "left";
      g.shadowBlur = 0;
      g.fillStyle = "#111111d9";
      g.beginPath();
      g.roundRect(-tw / 2 - 17, -fs * 0.82, tw + 34, fs * 1.6, 12);
      g.fill();
      let left = -tw / 2;
      group.forEach((q) => {
        g.fillStyle = q === p.words[i] ? "#ffca44" : "white";
        g.fillText(q.text, left, 0);
        left += g.measureText(q.text + " ").width;
      });
    }
  }
  g.restore();
}
export async function play(
  c: HTMLCanvasElement,
  p: Plan,
  assets: Assets,
  buffer: AudioBuffer,
  start: number,
  record: boolean,
  signal: AbortSignal,
  tick: (t: number) => void,
  until = p.duration,
) {
  const ac = audio(),
    src = ac.createBufferSource();
  src.buffer = buffer;
  await ac.resume();
  let rec: MediaRecorder | undefined,
    stream: MediaStream | undefined,
    stopped: Promise<Blob> | undefined;
  const frames: Blob[] = [];
  const fade = p.style.transition === "fade";
  // Never write to the paused preview cache. Alternate buffers for short
  // shots whose incoming and outgoing transition windows overlap.
  let tail = fade ? document.createElement("canvas") : undefined;
  let spare = fade ? document.createElement("canvas") : undefined;
  let captured: Shot | undefined;
  const videos = Object.values(assets).map((a) => a.video);
  let last: Shot | undefined;
  const first = current(p, start),
    v = assets[first.clipId].video;
  let prev = await transitionFrame(p, assets, first, start, signal);
  await seek(v, first.offset + start - first.start, signal);
  if (signal.aborted) return;
  paint(c, p, v, start, first, false, "", prev, tail);
  captured = first;
  if (record) {
    if (!window.MediaRecorder || !c.captureStream)
      throw Error("Recording is unavailable. Try desktop Chrome.");
    const dest = ac.createMediaStreamDestination();
    src.connect(dest);
    stream = c.captureStream(30);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    const mimeType = [
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mimeType) throw Error("No supported recording codec.");
    rec = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 5_000_000,
    });
    const recorder = rec;
    stopped = new Promise((ok, fail) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) frames.push(e.data);
      };
      recorder.onstop = () => ok(new Blob(frames, { type: mimeType }));
      recorder.onerror = () => fail(Error("Encoding failed."));
    });
    rec.start();
  } else src.connect(ac.destination);
  const zero = ac.currentTime;
  src.start(zero, start, Math.max(0, Math.min(until, p.duration) - start));
  try {
    await new Promise<void>((resolve, reject) => {
      let frame = 0;
      let lastTick = -Infinity;
      function stop() {
        cancelAnimationFrame(frame);
        signal.removeEventListener("abort", stop);
        resolve();
      }
      signal.addEventListener("abort", stop, { once: true });
      function draw() {
        try {
          const t = start + ac.currentTime - zero;
          if (
            signal.aborted ||
            t >= (record ? p.duration : Math.min(until, p.duration))
          ) {
            stop();
            return;
          }
          const shot = current(p, t),
            el = assets[shot.clipId].video;
          if (last !== shot) {
            if (last) {
              prev = captured === last ? tail : undefined;
              [tail, spare] = [spare, tail];
              assets[last.clipId].video.pause();
            }
            const want = shot.offset + t - shot.start;
            if (Math.abs(el.currentTime - want) > 0.045) el.currentTime = want;
            el.play().catch((err) => {
              if (err.name !== "AbortError") {
                cancelAnimationFrame(frame);
                signal.removeEventListener("abort", stop);
                reject(err);
              }
            });
            const next = p.shots[p.shots.indexOf(shot) + 1];
            if (next && next.clipId !== shot.clipId)
              assets[next.clipId].video.currentTime = next.offset;
            last = shot;
          } else if (
            !el.seeking &&
            Math.abs(el.currentTime - (shot.offset + t - shot.start)) > 0.22
          )
            el.currentTime = shot.offset + t - shot.start;
          if (el.readyState >= 2 && !el.seeking) {
            const capture = captured !== shot || shot.end - t <= 0.12;
            paint(
              c,
              p,
              el,
              t,
              shot,
              false,
              "",
              prev,
              capture ? tail : undefined,
            );
            captured = shot;
          }
          if (t - lastTick >= 1 / 30) {
            tick(t);
            lastTick = t;
          }
          frame = requestAnimationFrame(draw);
        } catch (err) {
          cancelAnimationFrame(frame);
          signal.removeEventListener("abort", stop);
          reject(err);
        }
      }
      draw();
    });
  } finally {
    src.stop();
    src.disconnect();
    videos.forEach((el) => el.pause());
    if (rec && rec.state !== "inactive") rec.stop();
    stream?.getTracks().forEach((t) => t.stop());
  }
  const result = await stopped;
  if (!signal.aborted && record && (!result || result.size < 2000))
    throw Error("Recording was empty. Keep the tab active and retry.");
  if (!signal.aborted && result?.type.includes("webm")) {
    const { fixWebmDuration } = await import("@fix-webm-duration/fix");
    return fixWebmDuration(result, p.duration * 1000, { logger: false });
  }
  return signal.aborted ? undefined : result;
}
