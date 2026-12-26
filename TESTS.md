# Verification • 23–26 December 2026

## Surf preview · 26 December

- Production build and unit checks passed. Seven targeted Chromium cases passed, covering the landing page on phone, tablet and desktop viewports, the import dialog, focus return, reduced motion at startup and while playing, audio controls, seeking and separate surf and balloon sources. Fixed transient horizontal overflow caused by the opening scale animation. The reduced-motion switch test starts a new page in normal mode before changing the preference.
- Tested the 24-second local preview and a real VP8/Opus export from the new demo after a four-second trim. FFmpeg decoded the 1280 × 720 export. Chromium viewport emulation does not cover physical devices or Safari. The desktop editor adapters remain mock-tested.

## Timed subtitle import and sync · 26 December

- Started from public main df3ad4a with PR #8 open. Checked its exact head 533fd33, successful Actions run 51895248860 and clean local unit, build and photo regression. Vercel deployment dpl_3TWrwTAHrLMRFwSHZfh697N7uzCM served df3ad4a. An anonymous Chromium smoke test via the workspace proxy returned HTTP 200, 120 BPM and 10 shots. Playback reached 1.44 s and Cut 4 seconds returned 20 s. The proxy test skipped certificate verification. This public version lacks the local changes.
- Reproduced early text on 533fd33. With the same bundled clip, “Bună” at 0–0.6 s and “Mai târziu” starting at 1.55 s, a paused frame near the start showed all three words. The new production build showed only “Bună”. The automated pause check uses the same grouping function as the compositor.
- Unit checks include UTF-8 BOM, CRLF, tags, entities, cue identifiers, malformed blocks, duration, overlap, word density, 4,000 word starts, boundary flags through plan restoration and non-destructive track shifts. Production build and separate vision, dialogue and sound checks passed. Optional downloaded ASR and translation models were not run.
- tests/subtitles.spec.ts uses generated text fixtures with real demo media. It covers keyboard focus, a 100 ms move and Undo, one frame of delay, limits, an invalid replacement, successful WebVTT replacement, JSON restore, unchanged locked shot and script, a scoped overflow check at 375/820/1440 px, an axe A/AA scan, Link ZIP content and video recording. These are simulated viewport sizes. No physical phone or screen reader was tested.
- FFmpeg decoded the 1280 × 720, 24 fps VP8/Opus export. Visual inspection of frames 0, 1, 13, 25, 37 and 49 showed no text, the four successive highlighted words of “Bună ziua” and “Alt cadru”, then no text. Converting the exported WebVTT to SRT with FFmpeg and reimporting both yielded identical words and millisecond times.
- The downloaded subtitle package passed the validator (27 files, 90 timeline frames at 30 fps, four words). Resolve dry run and mocks, Premiere and After Effects mocks only. No native desktop host was launched.
- Full production regression at local code commit 0b4f766 passed all 20 Playwright cases in 4.1 minutes on headless Chromium 158.0.8127.0. FFmpeg decoded 11 WebM outputs including landscape, portrait and square. No application dependency was added.

## Photo color · 26 December

- Pure checks (including invalid palettes and mix values), production build and all 19 local Chromium cases passed in this checkpoint. The browser suite took 3.6 minutes.
- tests/photo.spec.ts dispatches synthetic ClipboardEvent and DragEvent instances with browser-generated PNG files. The demo WebMs, local image analysis, canvas preview, plan downloads, restoration and recorded file are real. Verified unchanged shot data with a locked shot, unchanged words, exact preview recovery at zero, Undo, a replacement palette, removal and a clean axe scan of the restored Style view. No OS clipboard, physical file drag or screen reader was exercised.
- An additional Chromium session used a blue mountain PNG with the demo, saved the plan and rendered two shots at 80 mix. FFmpeg decoded the result. The host editor checks remain fixtures, dry runs and mocks. Native desktop projects still need validation.

## Cut preview and frame dissolves · 26 December

- The full local production regression passed all 18 Chromium cases in 3.8 minutes, including MiniLM, U²-NetP, recovery and exports. FFmpeg decoded ten browser exports without errors, including the three formats in the downloaded ZIP.

- Node 24 pure tests and TypeScript/Vite production build passed. Covered 12,960 cuts on and just off the 24 fps output grid, bounded preview windows, matte exclusions and opening transition navigation.
- Reproduced the paused preview mismatch on a16939a. A same-source cut at 1.000 s failed comparison against a separate Chromium seek to 23/24 s. The regression in tests/dissolve.spec.ts now passes. It uses a caption ending exactly at the boundary, a darker incoming shot, keyboard review with a locked neighbor, Escape, automatic return, loop preservation, an unchanged downloaded plan, an axe WCAG A/AA scan and simulated widths of 375, 820 and 1440 pixels.
- The 1280 × 720 WebM contained 72 frames. At the cut, the decoded 400 × 52 former caption area differed by 1.59/255 mean absolute RGBA levels from a clean JPEG reference. This is a local spot check. It excludes text that should only have appeared on the outgoing shot.
- Separate local Chromium 158 run on the production bundle used two FFmpeg derivatives of the original demo. The first was a 640 × 360 VP9 WebM with 80 ms frame intervals changing to 40 ms. The second was a VP9 MP4 with a 90° display matrix, correctly imported as 360 × 640. Assembled both 1.6 s takes with Dawn.wav, selected a dissolve, previewed the cut and exported a 720 × 1280 VP8/Opus WebM with 77 frames. FFmpeg decoded both exports. At 360 × 640, the final portrait frame differed from the auto-rotated source by 1.49/255 mean absolute RGB levels in paused preview and 6.43/255 after encoding.
- Three browser Link packages passed offline validation and Resolve dry run. The two fixture suites used mock Resolve, Premiere and After Effects APIs. Physical phones, HEVC, native editors and optional remote speech and translation models remain unverified.

## Precision timing · 24 December

- Reproduced the 45 ms end clamp with the original 25 fps demo take 01.webm. A request at 5.999 s gave 5.955 s and a different frame. After the fix, the same request gave 5.999 s and the same canvas image as an independent browser seek.
- Node 24 pure checks and TypeScript/Vite production build passed. Added 98 Slip/Slide plans spanning the available interval, restored from JSON, plus rejection checks for invalid times, locks, insufficient media and masks.
- Local headless Chromium 158, production bundle. Existing 16 cases passed together in 3 minutes. The new tests/timing.spec.ts passed separately in 10.8 seconds. It uses actual demo files, keyboard operation, a locked neighbor, a one-frame slip and beat slide, Undo/Redo, downloaded plans, axe and panel width checks at 375, 820 and 1440 pixels. It compares a paused final frame with a separate decoder and renders a three-shot WebM. Viewport tests simulate device sizes.
- FFmpeg decoded all five local VP8/Opus files without errors, including the 720 × 1280 adjusted export and the 1280 × 720 timing export (72 video frames at 24 fps, 3.020 s container). Three downloaded Link packages for the main demo, mask and motion cases passed the Python validator and Resolve dry run.
- Resolve, Premiere and After Effects mocks ran with fixtures. No native host session, physical phone, external ASR or translation model was tested here. Frame steps are time offsets and cannot guarantee a different source frame on every input.

## Multi-shot direction and motion · 24 December

- Complete local Chromium regression on the production bundle passed, 16/16 in 3.4 minutes. The separate 20-second export decoded to 480 VP8 frames. Its browser Link ZIP passed validation with 8 cuts, 43 markers and 22 words.
- Node 24 pure checks and TypeScript/Vite production build passed. Recovery tests include multi-target commands, locked targets, quoted labels, invalid values and a stubbed multi-shot mask detector. Four motion curves were checked at four split points and 101 samples each, including reversal and JSON reload. A browser regression caught a rounding error in the curve label on reversal. The identifier now tolerates floating point noise.
- Local headless Chromium 158, new Playwright case in tests/direction.spec.ts passed. It uses actual demo WebMs and the local MiniLM worker, a range proposal with a frame comparison, keyboard selection, selective paste, locks, discard, undo/redo, saved JSON, a Link ZIP and encoded output. Automated axe checks passed for the proposal and motion controls. Width checks at 375 and 820 pixels simulate viewports.
- FFmpeg independently decoded the 1280 × 720 VP8/Opus export. Video had 72 frames at 24 fps. Compared the exported frames at indices 18, 36 and 54 to full-resolution paused RGB previews at 25%, 50% and 75% of the 3-second shot. Mean absolute differences were 7.54, 7.56 and 7.58 on a 0–255 scale for this sample. The browser render uses lossy compression.
- Separate manual browser harness against the production build imported two 0.96-second derivatives of the original demo takes, 960 × 540 VP8 and 304 × 540 VP9. The Romanian two-shot command ran real local U²-NetP segmentation with five retained samples per shot, added a smooth push-in to both, then timed three caption words over the second shot only. FFmpeg decoded all 47 video frames of the 720 × 1280 VP8/Opus export without errors.
- Both browser motion and mask Link packages passed offline validation, each with 26 files, one cut and 90 frames on the 30 fps interchange timebase. Resolve dry run and mock Resolve, Premiere and After Effects host checks are separate from native desktop imports, which remain unverified. Optional external ASR and translation models were outside this pass.
- A synthetic 400-shot Node stress check planned four explicit adjustments in about 11–51 ms across ten local runs. All ten proposed plans restored. This measures planning only and excludes language inference, seeking, UI and rendering.

## Foreground, color and creative direction · 24 December

- Node 24 pure checks and TypeScript/Vite production build passed. Covered channel limits, neutral curve identity, lock handling, alpha interpolation, source swap, split and JSON recovery. A graded Link fixture now exercises the extra grade field. The initial validator rejected this field. Corrected it to verify the complete recipe against both style and grade.
- Local headless Chromium 158, 15/15 Playwright tests passed in 2.7 minutes. New end-to-end case ran actual ONNX foreground inference on bundled WebM footage and actual local MiniLM inference. Reviewed Romanian compound instructions, undo/redo, a semantic finish, matte pixel distribution, inversion, feather, RGB scope, comparison, reference grab, grouped slider undo, plan recovery, export and Link. Automated axe checks in the mask and grading states passed. A first manual worker test exposed an absent WASM module URL. Both loader and binary are now emitted as local Vite assets.
- Independent FFmpeg decode of the 3s 1280 × 720 VP8/Opus export passed for 72 frames. First-frame mean absolute error on 28,800 sampled red-channel values was 6.72/255 versus the paused canvas. This is a spot check, not a full sequence quality score. Offline Link validator passed on the masked 26-file package and unmasked 28-file package. Resolve dry run and mock Resolve/Adobe hosts only. No native desktop-editor or phone tests, and no optional external ASR or translation model tests.

## Import recovery — 24 December

- Complete local Playwright regression passed, 14/14 in 2.4 minutes including the two new cases.
- Node 24 unit suite and TypeScript/Vite production build passed. New queue fixtures cover exclusive MIME classification, duplicate precedence, natural numeric sorting, conflict-safe replacement and atomic handling of oversized batches.
- Local headless Chromium 158, production bundle. The first run exposed a CSS rule that displayed hidden file pickers as duplicate controls. The corrected dialog exposes one Add clips button. With a real VP8 take, WAV and two deliberately invalid files, both errors appeared before any /vision/ requests. Keyboard moves preserved focus. The error dialog fit a simulated 375px viewport with a long filename and axe reported no WCAG 2.0/2.1 A/AA violations in that state. Removing one error and replacing the other produced the expected two-shot order. A separate intercepted video request simulated a stall and cancellation returned within the 3s assertion.
- Additional local browser check outside the suite used 12 actual WebMs derived with FFmpeg from the six bundled takes (six landscape VP8 and six portrait VP9). Numeric sorting produced take1 through take12 in the downloaded JSON, 18.24s total at 120 BPM. No phone hardware or HEVC coverage.
- FFmpeg decoded the exported 20.02s 1280×720 VP8/Opus film and all three short format exports (1280×720, 720×1280, 720×720) without errors. The downloaded Link package passed offline validation (28 files, 8 cuts, 43 markers, 22 words, 600 frames). Resolve dry run and fixture mocks for Resolve and Adobe only. Native NLE imports and optional remote speech/translation weights remain unverified.

## Pro shot tools — 24 December

- Pure engine and recovery: passed, including 80 deterministic randomized reorder/ripple/duplicate sequences with valid source out-points, contiguous timings and reopened plans; invalid adjustment values rejected; locked shots protected; a split preserves the continuous animated framing trajectory. Existing engine and music analysis checks passed.
- Link validator: passed 23/25-file fixtures with normalized shot attributes, 3 cuts, 10 markers, captions optional; Resolve dry run and Resolve/Adobe API mocks passed. Native imports remain untested.
- TypeScript + Vite production build: passed.
- Local complete Chromium regression: **12 passed (1.9m)**; covers all previous paths and the new shot-tools workflow: native drag, manual Earlier/Later, ripple, duplicate, locks, canvas changed by crop, animated attributes, copy/paste, Link manifest, selected-shot loop and rapid pause/restart, responsive widths at 820/375 and draft recovery. Automated axe WCAG A/AA scan in new panel returned no violations; page error array empty. Screenshot: [shot tools](docs/shot-tools.png). No native mobile device or commercial NLE was used.
- The final extended Chromium case passed (27.3s), including a 3-second adjusted 720×1280 VP8/Opus export. The first decoded frame after a real seek and the paused preview had a mean absolute RGBA-channel difference of 1.50/255 on a 24×24 downsample; independent FFmpeg decoding confirmed the file and measured 4.68/255 (different scaler/color conversion). The initial browser test sampled before seeking and saw a blank frame; the decoder test was corrected, not the threshold. Review the remote CI outcome before promoting.


These logs are from the local production build and Chromium. Phone and tablet tests cover the landing screen and import dialog at simulated widths. The film workflow runs on desktop Chromium. Optional model downloads are excluded from the standard audio check. Empty transcript and translation fields in that check do not verify either model. Resolve and Adobe tests exercise mock hosts. The handoff file validated below was downloaded during the presentation recording. Paths in the logs are temporary.

## 24 December refinement (local)

Pure checks and production build passed. Targeted Playwright regression passed in Chromium: 1/1, 9.2 seconds. It covers timeline zoom, no document overflow at desktop width, lock-aware cut nudging and undo, edit diagnostics, combined Romanian/Italian commands, precise music volume, and format changes. Full local regression: **11 passed (1.7m)**, including actual on-device MiniLM, exports and recovery; axe and error arrays empty. Independent [GitHub Actions run 51464764523](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51464764523) passed install, unit checks, build and Chromium. Squash commit 6cde0dbf7a9f821169fe39a8609499d993e2537c has the exact tested source tree. Public production smoke: 120 BPM, 10 shots, edit review 100% on beat and 6/6 sources, 3.00→2.50s roll edit and Undo, combined command confirms 40% and 9:16, Undo. At simulated 375px phone width the full editor and 2× zoom had no document overflow. Recorded Link package: 27 files, 10 cuts, 52 markers, 22 words, 720 frames, Resolve dry run passed. Updated video 125s, 3,000 frames at 720p, decoded successfully with audio. Native-host and optional external model limits remain.

## Previous release verification (GitHub Actions)

[Successful run 51430944250](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51430944250), source tree for PR #1 / squash commit `2218f82889b96e4bd563bfe9093337cb8750a443`. The earlier run exposed an inaccessible Cancel import control; it was fixed inside the import dialog. No test was removed or skipped to obtain a pass.

- npm ci, pure rhythm/planner/recovery/Link checks and TypeScript/Vite production build: passed.
- Chromium / Playwright: **10 passed (1.1m)**. Landing and import layout at desktop, phone and tablet sizes; real demo, lock/recut, commands, narration, captions, video, editor and JSON downloads; picker, reference, ordered assembly, restore and all aspect ratios; actual MiniLM browser inference, word correction and autosave; manual split/undo/redo; import cancellation and corrupt clip reporting.
- Browser workflow reported `axe []`, `errors []`, `saved link.zip`, `saved plan.json`, `saved film.webm`.
- Link fixtures: 22/24 files, dry run and mock Resolve/Premiere/After Effects hosts passed. Native imports remain unverified. Optional external speech/translation model end-to-end testing remains unverified.

Production smoke test after the successful run: https://cadence-studio-dc.vercel.app loaded without sign-in, produced 10 shots at 120 BPM, preserved a lock while Energetic generated 20 shots, and Undo restored 10. MiniLM processed a two-part paraphrase, proposed 6 shots, applied on confirmation and Undo restored 10.

The local logs below are historical reference, not the latest release gate.

##  CHROMIUM_PATH=/tmp/chromium npm test

~~~text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> cadence@1.0.0 test
> playwright test

[WebServer] (node:208) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
[WebServer] (Use `node --trace-warnings ...` to show where the warning was created)
[WebServer] npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.
[WebServer] (node:221) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
[WebServer] (Use `node --trace-warnings ...` to show where the warning was created)

Running 7 tests using 1 worker

(node:255) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
  ✓  1 [Phone] › tests/layout.spec.ts:3:1 › Landing and import dialog fit screen (11.7s)
(node:354) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
  ✓  2 [Tablet] › tests/layout.spec.ts:3:1 › Landing and import dialog fit screen (9.4s)
(node:453) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
  ✓  3 [Desktop] › tests/layout.spec.ts:3:1 › Landing and import dialog fit screen (4.0s)
axe []
saved link.zip
saved plan.json
saved film.webm
errors []
  ✓  4 [Desktop] › tests/layout.spec.ts:27:1 › Real-media demo, lock, recut, command, package, captions, recording (3.0m)
  ✓  5 [Desktop] › tests/layout.spec.ts:99:1 › Picker imports video, music and reference (11.6s)
  ✓  6 [Desktop] › tests/layout.spec.ts:125:1 › Restore and all three rendered formats (31.1s)
  ✓  7 [Desktop] › tests/layout.spec.ts:159:1 › Ordered assembly preserves source order and disables opening overlay (4.1s)

  7 passed (4.5m)
~~~

##  CHROMIUM_PATH=/tmp/chromium node scripts/check-engine.mjs

~~~text
PASS • seven synthetic tempos, offset, meter, levels
PASS • hero, style changes, locks, 40s cap, 21 duration/source cases
~~~

##  node scripts/link_fixture.mjs

~~~text
Cadence Link OK • 20 files • 3 cuts • 10 markers • 0 words • 120 frames • Resolve dry run passed
Cadence Link imported 3 cuts and 8 marker frames
Resolve mock OK • 3 mock audio tracks • 0 subtitle cues
Adobe mocks OK • 10 Premiere markers • 0 AE text layers
Cadence Link OK • 20 files • 3 cuts • 10 markers • 2 words • 120 frames • Resolve dry run passed
Cadence Link imported 3 cuts and 8 marker frames
Resolve mock OK • 3 mock audio tracks • 2 subtitle cues
Adobe mocks OK • 10 Premiere markers • 2 AE text layers
~~~

##  CHROMIUM_PATH=/tmp/chromium node src/sound-check.mjs

~~~text
vite v8.4.5 building client environment for production...
transforming...
✓ 2 modules transformed.
rendering chunks...
computing gzip size...
../../../../tmp/cadence-audio-Lwco0h/assets/speechWorker-CXPYJqR4.js                       22.05 kB
../../../../tmp/cadence-audio-Lwco0h/assets/subtitleWorker-B6a0ywms.js                    888.28 kB
../../../../tmp/cadence-audio-Lwco0h/assets/flite-KnSLdzfh.wasm                        21,530.45 kB │ gzip: 14,700.95 kB
../../../../tmp/cadence-audio-Lwco0h/assets/ort-wasm-simd-threaded.jsep-B0T3yYHD.wasm  21,596.01 kB │ gzip:  5,168.67 kB
../../../../tmp/cadence-audio-Lwco0h/sound.js                                               4.42 kB │ gzip:      2.14 kB

✓ built in 5.25s
[PLUGIN_TIMINGS] JavaScript callbacks ran for 3.5s of the 5.2s build (67%).

  total  %build  calls   avg   max  callback
   2.7s     53%      1  2.7s  2.7s  plugin vite:worker-import-meta-url · transform

Learn more at https://rolldown.rs/reference/InputOptions.checks#bundlertimings

Audio checks passed {
  peaks: [ 0.4436408281326294, 0.5000110864639282, 0.2737537622451782 ],
  duration: 6,
  channels: 2,
  words: 8,
  ordered: true,
  ducked: true,
  transcript: '',
  translated: ''
}
~~~

##  python3 scripts/validate_link.py ../movie/recorded.zip

~~~text
Cadence Link OK • 23 files • 11 cuts • 52 markers • 22 words • 720 frames • Resolve dry run passed
~~~

## npm run build
~~~text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> cadence@1.0.0 build
> tsc --noEmit && vite build

vite v8.4.5 building client environment for production...
transforming...
[PLUGIN_TIMINGS] JavaScript callbacks ran for 2.6s of the 4.3s build (59%).

  total  %build  calls   avg   max  callback
   1.5s     34%      1  1.5s  1.5s  plugin vite:asset-import-meta-url · transform
   1.1s     25%      1  1.1s  1.1s  plugin vite:asset · load

Learn more at https://rolldown.rs/reference/InputOptions.checks#bundlertimings

✓ 3410 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                                       0.50 kB │ gzip:      0.31 kB
dist/assets/space-grotesk-vietnamese-wght-normal-D0rl6rjA.woff2       6.71 kB
dist/assets/inter-vietnamese-wght-normal-DhWuCktV.woff2              10.30 kB
dist/assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2               11.33 kB
dist/assets/inter-cyrillic-wght-normal-2agz58b6.woff2                18.78 kB
dist/assets/inter-greek-wght-normal-Cya7PFu9.woff2                   18.90 kB
dist/assets/space-grotesk-latin-ext-wght-normal-D9tNdqV9.woff2       18.94 kB
dist/assets/speechWorker-CXPYJqR4.js                                 22.05 kB
dist/assets/space-grotesk-latin-wght-normal-BhU9QXUp.woff2           22.28 kB
dist/assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2            25.98 kB
dist/assets/inter-latin-wght-normal-B-_oQOMI.woff2                   48.36 kB
dist/assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2               85.16 kB
dist/assets/tfjs-backend-wasm-BIA8cDLW.wasm                         311.12 kB │ gzip:    119.46 kB
dist/assets/tfjs-backend-wasm-simd-BrM3BlWr.wasm                    424.59 kB │ gzip:    138.54 kB
dist/assets/tfjs-backend-wasm-threaded-simd-BLCcuiBu.wasm           435.64 kB │ gzip:    143.45 kB
dist/assets/subtitleWorker-B6a0ywms.js                              888.28 kB
dist/assets/flite-KnSLdzfh.wasm                                  21,530.45 kB │ gzip: 14,700.95 kB
dist/assets/ort-wasm-simd-threaded.jsep-B0T3yYHD.wasm            21,596.01 kB │ gzip:  5,168.67 kB
dist/assets/index-BzGbl8AA.css                                       20.30 kB │ gzip:      6.11 kB
dist/assets/__vite-browser-external-CiK-FEd4.js                       0.08 kB │ gzip:      0.09 kB
dist/assets/src-Bb7_1Xzc.js                                          18.83 kB │ gzip:      4.44 kB
dist/assets/restore-5Crv_R2v.js                                      85.09 kB │ gzip:     24.30 kB
dist/assets/encode-D29lk4SM.js                                      218.41 kB │ gzip:     56.22 kB
dist/assets/index-DiqKtAzr.js                                       388.80 kB │ gzip:    130.04 kB
dist/assets/vision-CcqQ0UHG.js                                      636.42 kB │ gzip:    168.35 kB

✓ built in 10.23s
npm notice
npm notice New major version of npm available! 11.21.3 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
~~~


## Release candidate — 23 December, evening

- `npm run build`: PASS (TypeScript + Vite).
- `node scripts/check-engine.mjs`: PASS (seven synthetic tempos, timing offsets, locked cuts and 21 duration/source cases).
- `node scripts/check-rhythm.mjs`: PASS (adaptive drifting pulses, right-only and anti-phase stereo, silence fallback, bundled 120 BPM Dawn, story cues).
- `node scripts/check-recovery.mjs`: PASS (JSON round-trip, renamed source IDs after reordered import, malformed JSON, duplicate source and shot IDs, mismatched dimensions, invalid bounds, whitespace-only captions, split source continuity and repeated unique IDs).
- `node scripts/link_fixture.mjs`: PASS (22/24 file editor packages validated; Resolve dry run, Resolve mock audio tracks and Adobe mock markers/layers).
- Existing public Vercel release: verified in an anonymous Chromium cloud browser; landing, Try the demo, 120 BPM, 11-shot initial cut, lock, Energetic 22-shot cut preserving lock, Undo restoring 11 shots, playback and pause. This does not certify the newer local build.
- Previous-session test log: eight Playwright tests passed on the upgraded version before the ninth manual-split/recovery check was added. Current nine-test attempt could not launch `/usr/bin/chromium`: executable target was absent; official Chromium download returned 403 in this executor. Treat these tests as **blocked by environment**, not passing or evidence of application failure. Re-run all ten (including import-cancel regression) on a machine with Chromium before promotion. Native commercial editors and hardware iOS decoding remain unverified.

A tenth Playwright case was added for cancelling a new import and diagnosing a broken video while preserving the previous open timeline. It is included for the next Chromium run; browser evidence has not yet been collected for this new case.
