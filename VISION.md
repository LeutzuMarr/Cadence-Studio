# Vision, style transfer and reframing

The observations below describe the current vision pipeline. They supersede the older three-view description of the first prototype.

## From clips to intent

Each video contributes 2–18 measurements of light, sharpness, motion and camera shake. First the analyzer fits a small image translation between neighboring luminance samples. After the translation, regions with remaining motion attract the crop. Whole-frame changes contribute no motion bias when the residual is large. Without a vision model, edge density and this residual motion still produce a path.

A local MobileNet V1 sees up to seven full-frame samples spread across the clip, the best frame if distinct and a centered detail crop. A subject name requires multiple votes and enough aggregate confidence. The spatial activation map for that label steers nearby crop anchors with exponentially decreasing influence over time. The detail crop votes for the label but never supplies full-frame coordinates. The normalized mean of frame embeddings feeds similarity scoring. The edit plan stores the sample coordinates and tags without exporting raw embeddings.

The renderer eases between symmetrically smoothed anchors, then clamps the source rectangle to valid pixels. This is object saliency. Crowded shots, rapid occlusion and faces near an edge still need a visual check. The model was trained for ImageNet categories, so expect weak guesses on niche subjects.

## Reference and grade

The reference analyzer samples at 4 Hz for up to 18 seconds. It combines motion-compensated luminance error with RGB change, which can catch colour edits that preserve brightness. A brief flash or dip counts as a single event. Pacing has a minimum 0.75 s and maximum 5 s. A still supplies a default pacing suggestion. Typography and placement are heuristics, without font identification or OCR.

The grade uses the median luminance of the selected shot plus a smaller continuous local correction. A bounded cast adjustment and the four palette clusters steer shadow and highlight tints using screen and multiply blending. Grain uses one seeded noise plate with a deterministic translation at 24 Hz, enabling repeatable covers and renders. At zero grade strength there is no color pass. An explicit darker-intro command still applies independently. The renderer assumes SDR display RGB and does not provide calibrated HDR conversion or an exportable 3D LUT.

## Reproduce

Run `node scripts/check-vision.mjs` with Playwright Chromium installed, or set CHROMIUM_PATH to an installed executable. The check builds isolated modules, decodes the first original WebM, recognizes a balloon, loads both still and moving references and renders a portrait canvas. It checks crop bounds, repeatability, zero strength, highlight response and the fallback with blocked model requests. It does not test commercial NLE color management or hardware phone decoders.

## Foreground masks · 24 December

The mask worker runs the small U²-Net ONNX model in single-threaded WebAssembly. A separate muted decoder reads the shot at about four samples per second, capped at 25. One sample enters the worker at a time. Input RGB is normalized at 320 × 320. The first output map is reduced to a 96 × 96 4-bit alpha field. Near-empty and near-full maps are skipped. The edit is rejected if fewer than half of the requested maps survive. Cancel releases the worker and decoder.

Rendering interpolates adjacent fields in source time. Crop and mirror geometry are shared with the picture. Threshold and feather apply before a selective effect. A split can reuse the same data. The editor limits new edits to 480 total samples including duplicates to leave space for project metadata. Fast motion, occlusion, thin features and crowded scenes remain challenging. Longer shots have lower temporal resolution. No face identity model or named-object selector is used.

The global SDR grade uses per-channel lookup tables with weighted shadows, midtones, highlights, temperature, tint and fade, followed by a radial vignette. Exposure matching uses median sampled light and bounds each correction to ±0.55 EV. Luma and RGB scopes read a 120 × 66 preview at four updates per second. The split comparison is for paused review only.
