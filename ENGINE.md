# How Cadence chooses a cut

## Listen

The analyzer samples low-frequency, broadband and first-difference energy every 10 ms from up to two audio channels. The analyzer adds channel energies independently to preserve hits in one channel and avoid phase cancellation. Rising energy creates an onset curve. Repeating onset patterns vote for an integer tempo from 68 to 184 BPM using autocorrelation at eight multiples of the candidate period. The most consistent onset phase sets beat zero. Summed energy after each beat nominates the first beat of a four-beat bar. The peak combines onset strength, local energy and metrical weight. Coarse section labels come from bar energy and position.

When the stationary grid misses repeated attacks, a second dynamic program traces local peaks. It penalizes changes in tempo and abrupt changes in beat length. A stronger pattern must improve the onset support by at least 0.15 before it replaces the steady grid. The displayed tempo is the global estimate. The confidence number is the mean strength of distinct local attacks within 30 ms of the grid, discounted when fewer than six beats are present. It measures rhythmic evidence, not the probability of correct tempo or meter.

This DSP assumes four beats to a bar and allows local periods within 23% of the global period. It can pick half or double tempo, especially for swung music, silence or ambiguous percussion. Silent input falls back to a nominal 120 BPM. Below 0.32 support, the analyzer reports an estimated grid and a single free-time section. Section names describe approximate energy changes. They do not identify lyrics or repeated melodies.

## Look

Each source contributes 2–18 evenly spaced frames, generally two per second on short takes. Tiny luminance images support Laplacian edge measurements, exposure, contrast, global displacement via block matching and a shake estimate from changes in displacement. Each sample has its own score and crop anchor.

MobileNet V1 (0.25 width, 224 px, ImageNet) runs locally through TensorFlow.js WASM with a CPU fallback. The network sees the best measured frame, a centered square crop, and a frame around the middle. It only displays an object guess when two views agree and their summed probabilities clear a threshold. A class activation map combines the last spatial feature layer and classifier weights to estimate the subject position. That estimate biases the smoothed edge centroids over time for portrait and square framing. This is a coarse saliency tracker. It cannot guarantee that every face or moving subject remains visible.

The normalized 256-dimensional feature vector feeds a cosine similarity penalty during shot selection. A bounded session cache keeps embeddings out of project files. If loading fails, framing uses edge saliency, duplicate rejection still checks IDs and mean colors, and tone/motion tags remain. The model can misclassify unfamiliar footage. Treat object names as suggestions.

The 55 original weight shards from [Google's model endpoint](https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.25_224/model.json) were concatenated in manifest order without changing their values. The manifest now points to a single local file. The class list comes from [TensorFlow.js MobileNet](https://github.com/tensorflow/tfjs-models/tree/master/mobilenet). See public/vision/NOTICE.txt and LICENSE.txt. No footage goes to those services.

## Decide

Locks partition the available time into separate edit problems. Dynamic programming over beat pairs minimizes pacing error while favoring downbeats and fitting available source lengths. Each span uses a 720 ms target minimum, reduced when all sources are short. When beats are farther apart than the longest source, the planner also considers sub-beat cuts. A gap without a feasible grid path is divided evenly into source-safe segments. A strong in-range beat gets its own boundary when there is room. At that boundary the best scoring take gets priority. The shot picker considers moment quality across each candidate window, motion, shake, visual similarity, prior usage, reserved shots and source overlap. The scorer reserves source windows already used by upcoming locks and the hero. A directional continuity bonus helps neighboring moving subjects carry the eye across cuts. A poor sample inside an otherwise sharp window lowers its score. A manual lock wins over an automatic choice.

The planner caps output at 40 seconds. For a shortened edit whose full-song peak is unavailable it selects an in-range high-energy beat. Story roles and writing suggestions use templates driven by opening and closing motion, repeated object labels, the subject at the peak, exposure and stabilization gaps. Narration uses a target of 2.15 words per second and trims whole phrases. Check actual spoken duration against the cut. They are editable creative guesses. The model does not reconstruct events or identify people.

## Transfer a reference

An image contributes one sample. A reference video contributes up to 18 seconds at 4 Hz. Four RGB clusters form the palette. Differences between successive frames estimate cutting pace, fades and flashes. Luminance variance, color balance and low-amplitude edge residuals suggest contrast, warmth and grain. Areas with bright edge detail suggest text placement and overall edge density selects one of the bundled fonts. These are editable style suggestions. The analyzer does not identify a typeface or recover an original LUT.

## Reproduce

Run `node scripts/check-engine.mjs` on Node 24. It generates seven shifted synthetic pulse trains, checks tempo and downbeats, validates source and output boundaries, checks style changes and exact locks, exercises short-source fallback, and verifies the 40-second cap.

Run `node scripts/check-rhythm.mjs` to test accelerating clicks, phase-inverted and right-only audio, silence, the demo soundtrack, narrative details, malformed locks and short sources. Both stereo fixtures matched 48 of 48 synthetic hits within 25 ms. This result is limited to the fixtures.

On the bundled Dawn soundtrack, expect 120 BPM, downbeats every 2 seconds and an accent at 16 seconds. Under Chromium, import all six WebM files, select Cinematic, lock a shot and switch to Moody. The locked interval and source offset should stay identical. Switch to Energetic and check the increased number of cuts. Compare the 16-second hero with source scores. Decoder, timing and local model availability may affect individual tags and source order.
