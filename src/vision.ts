// Lazy, fixed local assets. Temporal samples and detail crops. Keep the CPU backend for
// deterministic results without a GPU requirement or WebGL shader warm-up.
import * as tf from "@tensorflow/tfjs-core";
import {
  loadLayersModel,
  model,
  type SymbolicTensor,
} from "@tensorflow/tfjs-layers";
import "@tensorflow/tfjs-backend-cpu";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import base from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url";
import simd from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url";
import threads from "@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url";

async function load() {
  setWasmPaths({
    "tfjs-backend-wasm.wasm": base,
    "tfjs-backend-wasm-simd.wasm": simd,
    "tfjs-backend-wasm-threaded-simd.wasm": threads,
  });
  if (!(await tf.setBackend("wasm").catch(() => false)))
    await tf.setBackend("cpu");
  const path = import.meta.env.BASE_URL + "vision/";
  const [net, names] = await Promise.all([
    loadLayersModel(path + "model.json"),
    fetch(path + "labels.json").then((r) => r.json() as Promise<string[]>),
  ]);
  const features = net.getLayer("conv_pw_13_relu").output as SymbolicTensor;
  const network = model({
    inputs: net.inputs,
    outputs: [net.outputs[0], features],
  });
  const kernel = net.getLayer("conv_preds").getWeights()[0].dataSync();
  return { network, names, kernel };
}
let loading: ReturnType<typeof load> | undefined;
export async function infer(canvas: HTMLCanvasElement) {
  const { network, names, kernel } = await (loading ??= load().catch((e) => {
    loading = undefined;
    throw e;
  }));
  return tf.tidy(() => {
    const input = tf.reshape(
      tf.sub(
        tf.div(tf.cast(tf.browser.fromPixels(canvas), "float32"), 127.5),
        1,
      ),
      [1, 224, 224, 3],
    );
    const [predictions, features] = network.predict(input) as tf.Tensor[];
    const p = predictions.dataSync(),
      data = features.dataSync();
    const best = p.indexOf(Math.max(...p));
    // Class activation map. For each of the 49 spatial cells, evaluate its
    // contribution to the predicted class before global average pooling.
    let x = 0,
      y = 0,
      total = 0;
    const vector = new Float32Array(256);
    for (let i = 0; i < 49; i++) {
      let weight = 0;
      for (let j = 0; j < 256; j++) {
        const a = data[i * 256 + j];
        vector[j] += a / 49;
        weight += kernel[j * 1000 + best] * a;
      }
      weight = Math.max(0, weight) ** 2;
      x += (weight * ((i % 7) + 0.5)) / 7;
      y += (weight * (Math.floor(i / 7) + 0.5)) / 7;
      total += weight;
    }
    // Unit embedding for similarity scoring (not serialized in exports).
    const norm = Math.hypot(...vector) || 1;
    return {
      label: names[best],
      confidence: p[best],
      x: total ? x / total : 0.5,
      y: total ? y / total : 0.5,
      vector: vector.map((v) => v / norm),
    };
  });
}
