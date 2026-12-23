# Sound and captions

The music, narration and sound effects all start at project time zero. The same 48 kHz stereo mix supplies preview, the video recorder and the editor handoff. A long voice track is trimmed to the film. A short one leaves silence. The music level controls the bed only.

## Audio path

- The browser decodes audio. OfflineAudioContext resamples the score and voice, then the mixer measures active samples, limits make-up gain, ducks music by up to 76% under speech, fades edges and soft-limits peaks. This balances sample levels without claiming broadcast LUFS compliance.
- Narration uses either an imported recording or CMU Flite's English SLT voice via a WASI worker and in-memory files. The synthesized voice sounds synthetic. A human recording is a better choice for a final voiceover. Flite's 21.5 MB runtime is served from the app on demand. The latest synthesized line stays in memory for replay. There is no system microphone capture.
- Seeded filtered noise, a frequency sweep and a bass transient create cut whooshes, the riser and a downbeat impact without sample licenses. The impact aims at the downbeat closest to the selected music peak. Underlying camera sound is excluded unless separately supplied as narration.
- WAV output is interleaved little-endian 16-bit PCM. The stereo master already includes the enabled mono stems. Mute the stems if playing the master in an editor.

## Caption path

Manual script timing estimates word length from punctuation and character counts. If the matching English narration has been synthesized, the estimator uses its measured duration. The snap helper moves onsets within 85 ms of beats, capped by neighboring word lengths. It respects the film end and prevents overlaps.

For actual spoken timing, the recognition worker downsamples to 16 kHz mono and runs [Whisper Tiny](https://huggingface.co/Xenova/whisper-tiny) on 25-second chunks with overlap. It accepts up to the first three minutes and defaults to English. Supply the correct source language. Timing, punctuation and recognition can be wrong, especially on music or noise.

[Multilingual M2M100](https://huggingface.co/Xenova/m2m100_418M) translates short phrases. The target words share the original phrase's time window evenly. This preserves the phrase boundaries, with no claim of phoneme alignment or dubbed audio.

Both tools use quantized ONNX models via Transformers.js and run inside short-lived browser workers. They request model files from Hugging Face when invoked. No media or caption text is sent there. Allow approximately 44 MB for speech recognition and 640 MB for translation plus the app's local 21.6 MB ONNX runtime. Cache retention depends on browser quota and mode. Translation may fail on memory-constrained devices. On a slow network, use manual captions for demos. Each model task times out after five minutes. These optional downloads are separate from the demo's base analysis.

## Verification

Run the following from the repository root with Node 24 and a Playwright Chromium installation. Set CHROMIUM_PATH to select a local executable.

```sh
node src/sound-check.mjs
node src/sound-check.mjs --models
```

The first command builds the production workers in a temporary directory, synthesizes an eight-word line, mixes it with effects, round-trips the WAV and tests timing order, peak limits and voice-triggered ducking. The second runs the actual neural models and asserts that the transcript contains Rome and the Italian translation contains Roma.

For a reproducible offline test, set MODEL_MIRROR to a directory containing whisper-tiny and m2m100_418M subdirectories. Keep each model's config.json, generation_config.json, tokenizer.json, tokenizer_config.json and onnx/{encoder_model_quantized,decoder_model_merged_quantized}.onnx files, plus preprocessor_config.json for Whisper. The test only redirects model requests to the local copies. It never substitutes inference results.

License files for [Flite](https://github.com/echogarden-project/flite-wasi), the WASI shim, Transformers.js and ONNX Runtime are under public/licenses. Model weights are not included in the repository.

### Observed production-worker test • 22 December 2026

The verification machine used Chromium 158, Node 24 and downloaded quantized model files on a local mirror. The live CDN path, Romanian output, phone hardware and real-world noisy field recordings have not been verified. In this temporary browser context the cache quota blocked persistence of the translation weights. Both inferences still completed.

```text
$ CHROMIUM_PATH=/tmp/chromium MODEL_MIRROR=/tmp/speech node src/sound-check.mjs --models
Unable to add response to browser cache: UnknownError: Failed to execute 'put' on 'Cache': Unexpected internal error..
Unable to add response to browser cache: QuotaExceededError: Quota exceeded..
Audio checks passed {
  peaks: [ 0.4436408281326294, 0.5000110864639282, 0.2737537622451782 ],
  duration: 6,
  channels: 2,
  words: 8,
  ordered: true,
  ducked: true,
  transcript: 'Hello everyone, welcome to the City of Rome.',
  translated: 'Ciao a tutti. Benvenuti nella città di Roma.'
}
```
