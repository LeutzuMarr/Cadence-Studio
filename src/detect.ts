import { video, seek } from "./media";
import type { Detector, MaskFrame } from "./mask";

function infer(worker: Worker, pixels: ImageData, signal: AbortSignal) {
  return new Promise<{ alpha: string; fraction: number }>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      done();
      reject(Error("Mask analysis stopped."));
    };
    const timer = setTimeout(abort, 60000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (e) => {
      done();
      if (e.data.error) {
        console.error(e.data.error);
        reject(Error("Could not run local segmentation. Reload and retry."));
      } else resolve(e.data);
    };
    worker.onerror = () => {
      done();
      reject(Error("The mask worker could not start."));
    };
    worker.postMessage(pixels.data, [pixels.data.buffer]);
  });
}
export function detector(urlFor: (id: string) => string): Detector {
  return async (shot, signal, progress) => {
    const span = shot.end - shot.start;
    const count = Math.min(25, Math.max(3, Math.ceil(span * 4) + 1));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    const worker = new Worker(new URL("./maskWorker.ts", import.meta.url), {
      type: "module",
    });
    let v: HTMLVideoElement | undefined;
    const frames: MaskFrame[] = [];
    try {
      progress("Opening source locally…");
      v = await video(urlFor(shot.clipId), signal);
      for (let i = 0; i < count; i++) {
        const at =
          shot.offset + ((span - Math.min(0.042, span / 4)) * i) / (count - 1);
        progress("Segmenting subject · " + (i + 1) + " / " + count);
        await seek(v, at, signal);
        signal.throwIfAborted();
        g.drawImage(v, 0, 0, 320, 320);
        const { alpha, fraction } = await infer(
          worker,
          g.getImageData(0, 0, 320, 320),
          signal,
        );
        if (fraction > 0.001 && fraction < 0.99) frames.push({ at, alpha });
      }
      if (frames.length < count / 2)
        throw Error(
          "No consistent foreground found. Try a shorter shot with a clearer subject.",
        );
      return frames;
    } finally {
      worker.terminate();
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    }
  };
}
