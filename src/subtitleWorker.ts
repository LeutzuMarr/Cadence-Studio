import { env, pipeline } from "@huggingface/transformers";
import type { Word } from "./types";
import ort from "../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url";
env.allowLocalModels = false;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {
    wasm: new URL(ort, self.location.href).href,
  };
}
const status = (progress: string) => self.postMessage({ progress });
// Use response.arrayBuffer() in Transformers.js. Its progress callback
// copies a growing buffer for every chunk when a host omits Content-Length.
const opts = { device: "wasm" as const, dtype: "q8" as const };
let heartbeat: ReturnType<typeof setInterval> | undefined;
function loading(model: string) {
  const start = Date.now();
  heartbeat = setInterval(
    () =>
      status(
        "Preparing " +
          model +
          " · " +
          Math.floor((Date.now() - start) / 1000) +
          " s",
      ),
    1500,
  );
}
async function hear(x: Float32Array, language: string) {
  const model = await pipeline(
    "automatic-speech-recognition",
    "Xenova/whisper-tiny",
    opts,
  );
  clearInterval(heartbeat);
  status("Listening locally…");
  const out = await model(x, {
    return_timestamps: "word",
    chunk_length_s: 25,
    stride_length_s: 4,
    task: "transcribe",
    language,
  });
  const chunks = (Array.isArray(out) ? out[0] : out).chunks ?? [];
  const words: Word[] = [];
  for (const { text, timestamp } of chunks) {
    const start = Math.max(words.at(-1)?.end ?? 0, timestamp[0] ?? 0);
    const end = Math.min(
      x.length / 16000,
      Math.max(start + 0.07, timestamp[1] ?? start + 0.35),
    );
    if (text.trim() && end > start)
      words.push({ text: text.trim(), start, end });
  }
  if (!words.length)
    throw new Error("No speech detected. Try a clearer recording.");
  return words;
}

async function convert(words: Word[], from: string, to: string) {
  // Avoid copying two large model bodies into a small private-mode cache.
  const quota = await navigator.storage?.estimate?.().catch(() => undefined);
  if (quota?.quota && quota.quota < 780_000_000) env.useBrowserCache = false;
  const model = await pipeline("translation", "Xenova/m2m100_418M", opts);
  clearInterval(heartbeat);
  const translated: Word[] = [];
  let i = 0;
  while (i < words.length) {
    status(
      "Translating locally · " + Math.round((i / words.length) * 100) + "%",
    );
    const start = words[i].start;
    const group: Word[] = [];
    do {
      group.push(words[i++]);
    } while (
      i < words.length &&
      group.length < 28 &&
      !words[i].cueStart &&
      words[i].start - words[i - 1].end < 0.5 &&
      !/[.!?]$/.test(words[i - 1].text)
    );
    const end = group[group.length - 1].end;
    const translationOptions = {
      src_lang: from,
      tgt_lang: to,
      max_new_tokens: 128,
    };
    const out = await model(
      group.map((w) => w.text).join(" "),
      translationOptions as unknown as Parameters<typeof model>[1],
    );
    const line = (
      Array.isArray(out[0]) ? out[0][0] : out[0]
    )?.translation_text?.trim();
    if (!line)
      throw new Error("Translation produced no text. Try a shorter sentence.");
    const tokens = line.split(/\s+/);
    // Keep source sentence bounds and avoid attributing equal screen time
    // to short articles and long content words.
    const weights = tokens.map((t: string) =>
      Math.sqrt(Array.from(t).length + 1),
    );
    const total = weights.reduce((a: number, b: number) => a + b, 0);
    let at = start;
    tokens.forEach((text: string, n: number) => {
      const until =
        n === tokens.length - 1
          ? end
          : at + ((end - start) * weights[n]) / total;
      translated.push({
        text,
        start: at,
        end: until,
        ...(n === 0 && group[0].cueStart ? { cueStart: true } : {}),
      });
      at = until;
    });
  }
  return translated;
}

self.onmessage = async ({ data }) => {
  try {
    loading(data.audio ? "Whisper (44 MB)" : "M2M100 (640 MB)");
    const result = data.audio
      ? await hear(data.audio, data.language)
      : await convert(data.words, data.from, data.to);
    self.postMessage({ result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    self.postMessage({
      error: /^No speech|^Translation produced/.test(msg)
        ? msg
        : "Could not run " +
          (data.audio ? "Whisper" : "translation") +
          ". Check network and available memory, or enter captions manually.",
    });
  }
};
