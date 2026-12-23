import { env, pipeline } from "@huggingface/transformers";
import { writeFile } from "node:fs/promises";
import { examples } from "./examples.mjs";
env.allowRemoteModels = false;
env.localModelPath = process.cwd() + "/public/models/";
const model = await pipeline("feature-extraction", "intent", {
  device: "cpu",
  dtype: "q8",
  session_options: { intraOpNumThreads: 2 },
});
const bank = [];
for (const [tool, phrases] of Object.entries(examples)) {
  const output = await model(phrases, { pooling: "mean", normalize: true });
  for (const row of output.tolist())
    bank.push({ tool, v: row.map((x) => Math.round(x * 10000)) });
}
await writeFile("src/intents.json", JSON.stringify(bank));
console.log(bank.length, "vectors");
