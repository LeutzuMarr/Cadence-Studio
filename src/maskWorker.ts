import mjs from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import * as ort from "onnxruntime-web/wasm";
import wasm from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import model from "./u2netp.onnx?url";
import { side, packAlpha } from "./mask";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  mjs: new URL(mjs, self.location.href).href,
  wasm: new URL(wasm, self.location.href).href,
};
let session: ort.InferenceSession | undefined;
self.onmessage = async ({ data }: { data: Uint8ClampedArray }) => {
  try {
    session ??= await ort.InferenceSession.create(
      new URL(model, self.location.href).href,
      { executionProviders: ["wasm"] },
    );
    const area = 320 * 320;
    const x = new Float32Array(area * 3);
    const mean = [0.485, 0.456, 0.406],
      sd = [0.229, 0.224, 0.225];
    let max = 1;
    for (let i = 0; i < data.length; i += 4)
      max = Math.max(max, data[i], data[i + 1], data[i + 2]);
    for (let i = 0; i < area; i++)
      for (let c = 0; c < 3; c++)
        x[c * area + i] = (data[i * 4 + c] / max - mean[c]) / sd[c];
    const out = session.outputNames[0];
    const result = await session.run(
      {
        [session.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, 320, 320]),
      },
      [out],
    );
    const pred = result[out].data as Float32Array;
    const mask = new Uint8Array(side * side);
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
      const left = Math.floor((((i % side) + 0.5) * 320) / side) - 1,
        top = Math.floor(((Math.floor(i / side) + 0.5) * 320) / side) - 1;
      let sum = 0;
      for (let y = 0; y < 3; y++)
        for (let j = 0; j < 3; j++) sum += pred[(top + y) * 320 + left + j];
      mask[i] = Math.round((15 * sum) / 9);
      if (mask[i] >= 8) count++;
    }
    self.postMessage({ alpha: packAlpha(mask), fraction: count / mask.length });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
