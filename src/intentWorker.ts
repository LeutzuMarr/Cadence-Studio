import { examples } from "./creative";
import { env, pipeline } from "@huggingface/transformers";
import ort from "../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url";
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = new URL("/models/", self.location.href).href;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {
    wasm: new URL(ort, self.location.href).href,
  };
}
import bank from "./intents.json";
async function load() {
  const model = await pipeline("feature-extraction", "intent", {
    device: "wasm",
    dtype: "q8",
  });
  async function embed(text: string[]) {
    const v = await model(text, { pooling: "mean", normalize: true });
    return v.tolist() as number[][];
  }
  const phrases = Object.entries(examples).flatMap(([tool, lines]) =>
    lines.map((text) => ({ tool, text })),
  );
  const extra = [];
  for (let i = 0; i < phrases.length; i += 8) {
    const chunk = phrases.slice(i, i + 8),
      vectors = await embed(chunk.map((p) => p.text));
    extra.push(
      ...chunk.map((p, j) => ({
        tool: p.tool,
        v: vectors[j].map((v) => Math.round(v * 10000)),
      })),
    );
  }
  const expanded = [...bank, ...extra];
  return async (queries: string[]) =>
    (await embed(queries)).map((vec) => {
      const scores = new Map<string, number>();
      expanded.forEach(({ tool: k, v }) => {
        scores.set(
          k,
          Math.max(
            scores.get(k) ?? -1,
            v.reduce((sum, n, j) => sum + n * vec[j], 0) / 10000,
          ),
        );
      });
      const [[key, score], [, second]] = [...scores].sort(
        (a, b) => b[1] - a[1],
      );
      return { key, score, margin: score - second };
    });
}
let loaded: ReturnType<typeof load> | undefined;
self.onmessage = async (e) => {
  try {
    loaded ??= load();
    const rank = await loaded;
    self.postMessage({ results: await rank(e.data) });
  } catch (e) {
    console.error(String(e));
    loaded = undefined;
    self.postMessage({
      error: "Language model unavailable. Use a quick edit or retry.",
    });
  }
};
