import {
  Output,
  WebMOutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";
import { outputFps as fps, needsHold } from "./transition";
import {
  current,
  seek,
  size,
  paint,
  transitionFrame,
  type Assets,
} from "./media";
import type { Plan, Shot } from "./types";
export async function encode(
  screen: HTMLCanvasElement,
  p: Plan,
  assets: Assets,
  buffer: AudioBuffer,
  signal: AbortSignal,
  tick: (t: number) => void,
) {
  const canvas = document.createElement("canvas");
  size(canvas, p);
  size(screen, p);
  if (
    !(await canEncodeVideo("vp8", {
      width: canvas.width,
      height: canvas.height,
      bitrate: 4_000_000,
    })) ||
    !(await canEncodeAudio("opus", {
      sampleRate: buffer.sampleRate,
      numberOfChannels: buffer.numberOfChannels,
    }))
  )
    throw Error(
      "Frame encoding unavailable. Choose real-time recording in Export.",
    );
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  const pictures = new CanvasSource(canvas, {
    codec: "vp8",
    bitrate: 4_000_000,
    keyFrameInterval: 1,
    latencyMode: "quality",
  });
  const soundtrack = new AudioBufferSource({ codec: "opus", bitrate: 160000 });
  output.addVideoTrack(pictures, { frameRate: fps });
  output.addAudioTrack(soundtrack);
  await output.start();
  let last: Shot | undefined;
  try {
    await soundtrack.add(buffer);
    soundtrack.close();
    for (let i = 0; i < Math.ceil(p.duration * fps); i++) {
      if (signal.aborted) {
        await output.cancel();
        return;
      }
      const t = i / fps,
        s = current(p, t),
        v = assets[s.clipId].video;
      const prior = needsHold(p, s, t)
        ? await transitionFrame(p, assets, s, t, signal)
        : undefined;
      await seek(v, s.offset + t - s.start, signal);
      signal.throwIfAborted();
      paint(canvas, p, v, t, s, false, "", prior);
      await pictures.add(t, Math.min(p.duration - t, 1 / fps), {
        keyFrame: last !== s,
      });
      if (i % 5 === 0 || last !== s) {
        screen.getContext("2d")!.drawImage(canvas, 0, 0);
        tick(t);
      }
      last = s;
    }
    pictures.close();
    await output.finalize();
    if (!target.buffer?.byteLength) throw Error("Could not encode the video.");
    return new Blob([target.buffer], { type: "video/webm" });
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
}
