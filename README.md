# Cadence Studio

[Try Cadence Studio](https://cadence-studio-dc.vercel.app) · [Demo guide](DEMO-DAY.md) · [Test results](TESTS.md)

**An on-device first cut for people with a camera roll and a song.** Built by David Catrina for ForgeHacks December 2026, Open Innovation.

A student covering a school trip can find the best two seconds in a take, see how that moment lines up with a song and keep the shot when changing the pace. The browser does the analysis and editing. A professional editor can take the same decisions into a desktop workflow.

![Cadence Studio editing Chasing Light, with timeline zoom and edit review](docs/studio.jpg)

[Copilot screenshot](docs/copilot.jpg) · [Portrait screenshot](docs/portrait.jpg) · [Shot tools screenshot](docs/shot-tools.png) · [Architecture diagram](docs/architecture.png)

## Bring your own subtitles

Open **Captions → Import SRT or VTT** with a film on the timeline. Choose a UTF-8 file with one non-overlapping track. The playhead moves to the first cue. Import replaces captions only. Use **Undo** to get the previous words back. Your narration script, music and cuts stay in place.

If the text trails the voice, select **Shift all captions → 0.1 seconds** and press **Earlier**. Use **Later** if it leads the voice. Choose one frame at 24 fps for fine adjustments or half a second for larger offsets. A disabled direction would move text outside the film. **Edit words** puts keyboard focus in the word field for individual corrections.

Cadence divides each cue evenly among its words. These are estimated highlights. The preview and video show up to four words together and start a fresh group on imported cue boundaries, sentence endings or pauses over half a second. Cadence Link includes phrase subtitles and separate word timing files. Choose captions-readable.srt or captions.vtt for phrases.

Use plain subtitle blocks separated by blank lines, up to 500 KB and 4,000 words. Each word needs at least 42 ms on average within its cue and at most 80 UTF-16 code units. Trim cues to the film before importing. Formatting, positioning, overlapping speakers and embedded karaoke timestamps are outside this importer. Keep the original file for those details.

## Start here

The home page plays **Chasing Light**, a muted surf montage. Pause, unmute, scrub the filmstrip or open the player. Reduced motion and supported data-saving settings start on a still. **Try the demo** analyzes the same six takes and creates a fresh cut. The editable timeline can differ from the six-shot home page montage.

To reopen a saved balloon edit, use the [classic demo](https://cadence-studio-dc.vercel.app/?demo=classic) and select **Try the demo**. Its original filenames and downloads remain separate. Use the classic version to follow older screenshots and recordings.

Use current desktop Chrome or Edge. Click **Try the demo** for six surf clips and a 24-second score. Let analysis finish, press Play and select the climax at 00:16. Click **Lock**, then **Energetic**. Undo and unlock. Open **Cut timing** to move an adjacent boundary by a beat or 0.1 seconds without changing film length; use the timeline zoom for precision. Open **Edit review** for measured cut alignment, source coverage and clickable cautions. Try **Copilot → Volumul muzicii 40%; Formato 9:16** to preview a combined edit, then undo. Open **Shot** to drag a clip on the timeline or use Earlier/Later, ripple delete, duplicate when the song has room, animate a manual crop between start and end poses, set individual exposure and saturation, and copy shot attributes. The loop button repeats the selected shot for preview; project settings list the keyboard shortcuts. Use **Export → Render video** or **Cadence Link** to take the cut with you.

For your own media, choose New project, add up to 60 clips with unique filenames, then choose one soundtrack under 100 MB. Start with 10–30 clips for best responsiveness. Cancel a long import without replacing the open project. The importer checks every clip for a readable first frame and usable duration before visual analysis. If several fail, use **Replace** or **Remove** on each flagged row. Replacement keeps the position. A later damaged frame can still fail during analysis. For ordered edits, use **Sort by name** to put take2 before take10, then fine-tune with the up and down arrows. Duplicate video names keep the first selection. An optional image or reel guides the style. Automatic cuts use up to the first 40 seconds. **Keep clip order** instead assembles entire takes in the order listed up to the shorter of the song and three minutes. The soundtrack replaces source audio. To keep speech, add a separate narration file in Sound.

The project lives in memory by default. Open the title menu to save the plan before closing, or opt into on-device autosave (metadata, text and any sampled mask silhouettes). Reopen the same project and select Restore draft. Restore validates source identifiers, names, dimensions, timing and caption boundaries. Reopen the same clips and music or use the bundled demo, then restore the JSON via the title menu. Recorded voice must be reattached. A plan includes filenames, text, metadata and any low-resolution foreground silhouettes. It does not embed the source video. Only share exports you intend to disclose.

## Color a film from a photo

Open a film, then drop a single photo onto the editor, paste an image with Ctrl/Cmd+V outside a text field or choose **Style → Photo color → Choose photo**. Try a blue landscape against the warm demo. Use a browser-readable PNG, JPEG, WebP or AVIF up to 25 MB. Pasting an image URL as text does not fetch it.

The four swatches show the local k-means palette. Cadence maps it to the picture by luminance, keeping detail from the source. It applies to all shots, including locked ones. Cuts, framing, individual settings, captions and sound stay in place. **Photo mix** starts at 80. Set it to zero for comparison, choose **Remove photo color** to clear it or use **Undo**. The plan stores the swatches and amount. The reference photo stays out of the plan.

This is a palette transfer. It does not infer a color for each object or reproduce a professional LUT. **Match a reference** is a separate workflow that can also recut the film.

## Check a transition with sound

Select a shot and open **Director → Cut timing**. Choose the boundary before or after it, then use **Preview cut**. Listen to up to one second on each side, limited to those two shots. The playhead returns when the preview finishes. **Stop preview** or Escape returns early. The preview works on locked footage and plays once even with shot looping on. It leaves the edit plan unchanged.

Clicking a shot in the strip moves just past its opening dissolve or flash when there is room. Scrub back to inspect the blend. **Frame dissolve** holds the outgoing picture for a 240 ms blend. Titles and captions follow their own times. The paused film and frame-by-frame export use the same outgoing sample on the 24 fps clock. Real-time playback and recording use a recent decoded frame and can vary with device load. Original view, grade comparisons and Copilot stills isolate the selected shot.

## Fine-tune a cut without changing film length

Open **Shot → Precision timing** and pick one shot. Each button press makes a single undoable edit. The readout shows the new interval in seconds. Use Tab and Enter to adjust it from the keyboard.

| Goal | Tool | What stays fixed |
| --- | --- | --- |
| Start the action a little later in the source clip | Slip later | Both cuts and neighboring shots |
| Move the whole shot to the next beat | Slide → Nearest beat → Slide later | The selected source frames, shot duration and outer edges of the neighboring shots |

One frame means 1/24 second on the export clock. A phone clip can have a different frame rate. The 0.25-second step is useful for larger changes. Beat steps align the **start** of a slide with the previous or next estimated beat. Neither tool moves captions or the soundtrack. Check dialogue sync after editing.

Slide needs two unlocked neighbors and enough source footage. It will not shorten either neighbor below 0.35 seconds or extend a masked neighbor. Motion on a trimmed neighbor runs over its new duration. Slip requires an unlocked shot without a mask. Both tools disable steps that do not fit. For a full-length ordered take, split or trim first to make room.

## Direct a look in your own words

In **Copilot**, try “make the camera slowly move closer”, “make the lighting more consistent” or “prepare the film for a vertical reel”. A local sentence model matches English paraphrases to supported tools. Explicit commands cover additional Romanian and Italian phrases. Review the proposed changes, then confirm once or discard. A single Undo reverts the combined proposal. The matcher cannot invent arbitrary effects or identify particular people. Check the review before committing.

| Request | Result |
| --- | --- |
| Maschează subiectul și zoom in lent; Ton cald | Keep the foreground sharp, soften its surroundings, push in and warm the film |
| Mask the subject on shot 2; Slow zoom in | Apply both tools to shot 2 |
| Uniformizează expunerea și dă-i un ton cald | Match unlocked shots and apply the Amber film grade |
| Highlights -18; Shadows +8; Tint +4 | Adjust three film-wide tonal controls |
| Polish the film | Match exposure, apply a Film look, limit grain and use dissolves without rebuilding the sequence |

**Shot → Subject mask** runs U²-NetP locally on the original shot. The effect targets the selected foreground or background. Use the matte view to inspect edges, then return to the desired effect before rendering. Matte only produces black and white output for that shot. A normal render includes the chosen effect. Check movement, thin edges and multiple subjects carefully. Interpolated samples may drift and are unsuitable for privacy redaction. Source changes can clear masks. Lock shots before automatic recuts.

**Style → Color grading** provides shadows, midtones, highlights, temperature, tint, fade and vignette. Grab a temporary still, check the luma waveform or RGB parade and drag Compare across a paused frame. The scopes sample the displayed preview, including titles. They are approximate SDR diagnostics. The comparison divider stays out of exports. Match exposure replaces the exposure on unlocked shots. Manual framing and sequence order stay intact.

## Direct several shots together

Select a shot and Shift-click the last one in the timeline. On a touch screen use **Select range**, then tap the last shot. With a keyboard, focus a shot and press Shift + Enter to extend. Gold tracks the playhead. Mint marks the range. Escape clears it. In **Shot**, use **Copy** before selecting the destination range, then paste just framing or color. Single-shot controls below the range panel still edit only the active shot.

In **Copilot**, a named target takes precedence over the range. Subsequent picture steps in a request follow that target until another one is specified. The film controls for pacing, style, output format and soundtrack remain global. Use up to four instructions. A semicolon or a line break separates steps. Use quotes around literal text with punctuation.

| Try this request | What to check in Review |
| --- | --- |
| Pan right on shots 2–4 and set saturation to 115% | Three shots with a smooth horizontal move and richer color |
| Luminează cadrele 2 și 4 și panoramează spre dreapta | Shots 2 and 4 only, each with +0.25 EV and a rightward pan |
| Panoramica a sinistra sulle inquadrature 2 e 5 | The selected pair moves left |
| Temperature -20 on shot 3; Tint +8 | Two white balance offsets on shot 3 |
| Tilt up at 6s | The whole shot containing that moment |
| Caption on shot 2: “Wind and water” | Three words timed over the second shot |
| Blur background on shots 1–2; Slow zoom in | Local foreground samples and a push-in on each shot |

Use **Before** and **After** to compare individual frames in a shot proposal. Scrub or step through its targets without moving the main playhead. This comparison checks still frames and omits the prior frame of a dissolve. Confirm once or discard. **Quick edits** buttons remain immediate. A locked target stops a batch picture adjustment. Use “all unlocked shots” to deliberately omit locks. Local segmentation is limited to four shots per step. Check the listed targets, especially after free-form English matching. The first and last shot, numbered lists, ranges, same-source shots and times in seconds are supported. The tool cannot infer every phrasing or arbitrary effects.

**Shot → Framing** includes six editable camera moves, a scrub graph, Linear, Ease in, Ease out and Smooth interpolation, and Reverse for the camera move. Source playback direction stays the same. Splitting a move keeps the curve on each side. The resulting segment can show Custom. The moves use a digital crop, so inspect the edges and source resolution. **Shot color** adds temperature and tint offsets to the film grade. Exposure accepts −1 to +1 EV, saturation 0–200%, static zoom 100–300% and shot temperature and tint −100 to +100. [Cadence Link](LINK.md) includes the motion and color recipe for manual finishing.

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

The surf montage, stills and six edited takes in `public/demo/coast*` use footage under the [Pexels License](https://www.pexels.com/license/). The clips were trimmed, reframed, color graded and conformed to 24 fps. The landing film uses four seconds per take with the original Dawn score. These are sample assets for the project, subject to the source license. No sponsorship is implied.

| Take | Source |
| --- | --- |
| 01 | [Taryn Elliott · Back View of a Surfer Walking on the Beach](https://www.pexels.com/video/back-view-of-a-surfer-walking-on-the-beach-8677761/) |
| 02 | [Taryn Elliott · A Surfer Walking into the Ocean](https://www.pexels.com/video/a-surfer-walking-into-the-ocean-8677881/) |
| 03 | [정규송 Nui MALAMA · Silhouette of Surfer with Surfboard on Beach at Dusk](https://www.pexels.com/video/silhouette-of-surfer-with-surfboard-on-beach-at-dusk-35257514/) |
| 04 | [Taryn Elliott · Aerial Footage of Man Surfboarding in Sea](https://www.pexels.com/video/aerial-footage-of-man-surfboarding-in-sea-6624630/) |
| 05 | [Lukas Rodriguez · Aerial Footage of a Surfer](https://www.pexels.com/video/aerial-footage-of-a-surfer-7193316/) |
| 06 | [8Percent Media · Surfer at Sunset on Tranquil Beach](https://www.pexels.com/video/surfer-at-sunset-on-tranquil-beach-36146021/) |

The classic balloon clips, poster, thumbnails and instrumental were generated for this project. The terrain, balloon geometry and light are rendered by [dawn.cpp](tools/dawn.cpp). The score is synthesized by [dawn.py](tools/dawn.py). The original classic demo assets may be reused royalty-free. The optional walkthrough uses a separate synthetic Kokoro voice, distinct from the English Flite voice inside the editor.

Foreground segmentation uses [U²-NetP](src/U2NET-NOTICE.txt) and ONNX Runtime Web.

React, Vite, TypeScript, Radix UI and Radix Colors, Lucide, Fontsource Space Grotesk and Inter, TensorFlow.js, Transformers.js, Flite, Mediabunny, fflate, Zod, Playwright and axe power the app and tests. See [vision notices](public/vision/NOTICE.txt), [MiniLM notices](public/models/intent/NOTICE.txt) and [audio licenses](public/licenses). The project uses pretrained models. No model was trained from scratch. AI coding tools assisted development during the event.
