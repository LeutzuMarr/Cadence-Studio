# Cadence Studio

[Try Cadence Studio](https://cadence-studio-dc.vercel.app) · [Demo guide](DEMO-DAY.md) · [Test results](TESTS.md)

**An on-device first cut for people with a camera roll and a song.** Built by David Catrina for ForgeHacks December 2026, Open Innovation.

A student covering a school trip can find the best two seconds in a take, see how that moment lines up with a song and keep the shot when changing the pace. The browser does the analysis and editing. A professional editor can take the same decisions into a desktop workflow.

![Cadence Studio editing Chasing Light, with timeline zoom and edit review](docs/studio.jpg)

[Copilot screenshot](docs/copilot.jpg) · [Portrait screenshot](docs/portrait.jpg) · [Shot tools screenshot](docs/shot-tools.png) · [Architecture diagram](docs/architecture.png)

## Start here

Use current desktop Chrome or Edge. Click **Try the demo** for six original WebM takes and a 24-second score. Let analysis finish, press Play and select the climax at 00:16. Click **Lock**, then **Energetic**. Undo and unlock. Open **Cut timing** to move an adjacent boundary by a beat or 0.1 seconds without changing film length; use the timeline zoom for precision. Open **Edit review** for measured cut alignment, source coverage and clickable cautions. Try **Copilot → Volumul muzicii 40%; Formato 9:16** to preview a combined edit, then undo. Open **Shot** to drag a clip on the timeline or use Earlier/Later, ripple delete, duplicate when the song has room, animate a manual crop between start and end poses, set individual exposure and saturation, and copy shot attributes. The loop button repeats the selected shot for preview; project settings list the keyboard shortcuts. Use **Export → Render video** or **Cadence Link** to take the cut with you.

For your own media, choose New project, add up to 60 clips with unique filenames, then choose one soundtrack under 100 MB. Start with 10–30 clips for best responsiveness. Cancel a long import without replacing the open project. If a clip cannot be decoded, the importer identifies it so you can remove or convert it. An optional image or reel guides the style. Automatic cuts use up to the first 40 seconds. **Keep clip order** instead assembles entire takes in the order listed up to the shorter of the song and three minutes. The soundtrack replaces source audio. To keep speech, add a separate narration file in Sound.

The project lives in memory by default. Open the title menu to save the plan before closing, or opt into on-device autosave (metadata and text only). Reopen the same project and select Restore draft. Restore validates source identifiers, names, dimensions, timing and caption boundaries. Reopen the same clips and music or use the bundled demo, then restore the JSON via the title menu. Recorded voice must be reattached. A plan includes filenames, text and metadata but does not embed footage. Only share exports you intend to disclose.

## Run locally

Use Node 24, npm and a modern browser. No API keys are needed. Use localhost or HTTPS for WebCodecs.

```sh
npm ci --ignore-scripts
npm run dev
```

For production run `npm run build` then `npm run preview`. Deploy the static `dist` directory. The supplied Vercel configuration builds from source. Keep model assets and workers at the same origin. The application does not send footage or audio to a server. MobileNet and MiniLM are served from the application origin. The local MiniLM binary is checksum-verified before build. Optional speech recognition and translation models download from Hugging Face when requested. A download reveals standard network metadata to the model host.

## How it works

The unit of exchange is a typed [edit plan](src/types.ts). All time values are seconds before conversion to an editor timebase.

```mermaid
flowchart TD
  A[Footage] --> B[MobileNet and moment scores]
  C[Song] --> D[Onsets and energy]
  B --> E[Director and story]
  D --> E
  E --> F[Edit plan]
  G[Reference and creator edits] --> F
  H[Voice and timed words] --> F
  F --> I[Canvas and audio mix]
  I --> J[Preview and video export]
  F --> K[Cadence Link and social copy]
```

- **Music and clip analysis** use onset autocorrelation, adaptive beat tracking with a confidence estimate, bar energy and up to 18 visual samples per clip. MobileNet V1 makes local object predictions, supplies embeddings for comparing takes and biases crop anchors using spatial activations. Weak predictions are suppressed. The cues remain estimates.
- **Director and story** combine dynamic programming over beat boundaries with greedy source selection. A hero shot is reserved for the strongest usable accent. Style pacing, reuse penalties, sample quality and locks influence the cut. Titles, narration and missing-shot advice use rules and templates.
- **Style DNA and color** estimate palette, contrast, noise, transition cues, pace, type treatment and position. Presets and reference looks share the compositor. Grain and color are approximations. A still cannot reveal real editing cadence or identify a font reliably.
- **Copilot** combines explicit commands with a local quantized all-MiniLM-L6-v2 sentence-embedding model. The latter ranks paraphrases against an intent bank; it proposes up to four changes, rejects uncertain matches and shows a review before committing. Try “give the shots room to breathe and soften the transitions”, “Replace shot 2” or “Add caption: Here we go”. Explicit commands also accept selected Romanian and Italian aliases, percentages, aspect ratios and semicolon-separated edits. Natural-language MiniLM matching remains English. Changes are reversible. This is classification and tool use, not a general conversational language model.
- **Sound and captions** use local English Flite or recorded narration, dialogue-informed ducking, generated effects and estimated beat-aware word timing with editable words and time boundaries. Optional Whisper and M2M100 workers recognize speech and translate English, Italian or Romanian. Downloads are about 44 MB and 640 MB. Use the script path on constrained devices.
- **Precision and review** offer a scrollable 1×/2×/4× timeline, bounded roll edits with beat snapping, lock-aware controls, and a review based on measured cut alignment (±80 ms), source use and sampled quality. Review findings link back to editorial moments and appear in the report. They are diagnostic hints, not an aesthetic rating.
- **Shot tools** add sequence reordering, duration-changing ripple delete/duplicate, per-shot auto or manual framing, interpolated start/end poses, horizontal mirroring, exposure and saturation, copy/paste attributes, a selected-shot loop and keyboard navigation. Ripple changes video timing but keeps music/captions on their clock. Locks protect the affected shots and the soundtrack limits duplication. Picture adjustments use the same compositor for preview and export. An AI recut may replace unlocked shots; use Undo or lock important edits before recutting.
- **Distribution** offers 16:9, 9:16 and 1:1, a JPG cover, social copy, JSON, report and video. Subject framing is approximate. Inspect portrait crops. The 24 fps WebCodecs path trades time for consistent output. Real-time MediaRecorder depends on device load. Keep the tab visible and allow downloads. Native decoding varies, especially for HEVC phone footage. Convert incompatible footage to WebM or H.264 MP4 first.
- **Cadence Link** exports FCP 7 XML, EDL, beat and section markers, SRT, ASS, timing sheets, WAV stems and scripts. Follow [LINK.md](LINK.md) for the 30 fps conform and host-specific steps. The scripts were tested with fixtures, dry runs and mock hosts. Native editor imports require confirmation on desktop. Browser effects do not automatically round-trip. Shot framing, motion and tone are preserved in plan.json and shot-attributes.json for manual recreation in a native editor.

## Verification and further reading

```sh
npx playwright install chromium
npm run check
npm run test:unit
node scripts/check-vision.mjs
node scripts/check-dialogue.mjs
node src/sound-check.mjs
```

Set CHROMIUM_PATH to an installed executable if needed. The browser suite uses temporary files under /tmp on Linux. For optional model tests see [SOUND.md](SOUND.md). See [release checklist](RELEASE.md), [vision pipeline](VISION.md), [dialogue tests](scripts/DIALOGUE.md), [architecture](ARCHITECTURE.md), [engine details](ENGINE.md), [progress](PROGRESS.md) and [test log](TESTS.md). Test new footage before a live session. Automated checks cannot guarantee error-free operation across devices.

## Credits

The six balloon clips, poster, thumbnails and instrumental were generated for this project. The terrain, balloon geometry and light are rendered by [dawn.cpp](tools/dawn.cpp). The score is synthesized by [dawn.py](tools/dawn.py). No stock footage, commercial music or external sample packs are bundled. These original demo assets may be reused royalty-free. The optional walkthrough uses a separate synthetic Kokoro voice, distinct from the English Flite voice inside the editor.

React, Vite, TypeScript, Radix UI and Radix Colors, Lucide, Fontsource Space Grotesk and Inter, TensorFlow.js, Transformers.js, Flite, Mediabunny, fflate, Zod, Playwright and axe power the app and tests. See [vision notices](public/vision/NOTICE.txt), [MiniLM notices](public/models/intent/NOTICE.txt) and [audio licenses](public/licenses). The project uses pretrained models. No model was trained from scratch. AI coding tools assisted development during the event.
