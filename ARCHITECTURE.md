# Cadence Studio • Architecture decision record
A solo creator with a folder of unrelated phone takes needs a defensible first cut and an easy way to correct it. The judge should hear a musical accent, see the strongest shot arrive, select that shot, understand the choice, lock it and change everything around it. The same cut has to open outside the browser.

## Decision
1. A cloud render queue could normalize codecs and run bigger models. It would also require uploads, infrastructure, retention controls and network access at showtime.
2. FFmpeg WASM could render offline using a filter graph, at the cost of copying inputs into a virtual filesystem, a large runtime and two implementations of composition.
3. Choose native video decode, a shared Canvas 2D compositor and Web Audio. Capture canvas and a mixed destination stream into MediaRecorder. The Chromium probe returned true for VP8/Opus WebM and exposed AudioContext and captureStream. VideoEncoder was absent on the blank probe page. This route prioritizes wide availability over frame-exact encoding. Keep tab visible while recording. A single Web Audio clock drives picture, captions and effects. Local speech synthesis alone has no standard capture sink, so mix synthesized PCM or recorded narration into the audio graph.

## Contract
One serializable Plan snapshot per edit. Seconds are relative to music start, source offsets relative to their original file. Shots reference clip ids. Never store DOM elements, blob URLs, or AudioBuffers in the plan. A runtime map owns those. Undo/redo stores snapshots. Locking a shot protects its source and interval across style changes. Export converts absolute boundaries to frames once. The raw timeline, styled film and editor handoff share decisions but NLE effects need reconforming.

```mermaid
flowchart TD
  A[Phone footage] --> V[Local vision and scoring]
  B[Song] --> M[Onsets and energy]
  V --> D[Director and story]
  M --> D
  D --> P[Edit plan]
  R[Style reference] --> P
  C[Commands and locks] --> P
  W[Narration and word timing] --> P
  P --> F[Canvas and Web Audio]
  F --> X[Preview and recording]
  P --> L[Cadence Link]
  P --> S[Social copy and cover]
```

## Delivery gates
1. Real video and audio decode, measured BPM and visual features, on-device model output. Offline baseline first. Larger Whisper and translation models optional with explicit downloads. No external inference.
2. Planner invariants, explanations, locks, different style and actual command changes. One editor shell, keyboard controls, responsive layout.
3. Render a demo and inspect streams, duration, dimensions and playback. Compare portrait and landscape. Check errors on invalid input.
4. Parse downloaded editor archive and dry-run Resolve. Adobe scripting and host-specific caption support need workstation verification. Prefer portable EDL, SRT and scripting over a signed UXP panel. FCPXML remains an optional interchange route.
5. Check documentation against observed results, production build and deployment access. Never claim an external integration passed from a mock alone.

## Technical references
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream
- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamAudioDestinationNode/stream
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
- https://huggingface.co/docs/transformers.js/
- https://developer.adobe.com/premiere/uxp/introduction/
- https://developer.apple.com/documentation/professional-video-applications/fcpxml
- Resolve's bundled Developer/Scripting/README.txt is authoritative for the installed version.

## Implementation update • 23 December
The blank-page capability probe underestimated secure-context support. Chromium on localhost exposed VideoEncoder and AudioEncoder. Under contention, the real-time path could return fewer than 100 frames in a 20-second movie. The default on supported browsers now seeks, paints and submits frames at explicit 1/24-second timestamps using Mediabunny, VP8 and Opus. A slower machine takes longer to finish instead of silently missing intermediate images. Real-time capture remains available. Editor project timing is independently rounded to 30 fps. Validate against the rendered reference.

The film length cap applies to automatic planning. Ordered assembly preserves source order for a presentation up to 180 seconds. The plan importer validates a JSON schema and reconciles source names and durations. Reopening original media is intentional. The app does not store large personal clips in persistent browser storage.

## Implementation update • 23 December
The secure-context test exposed VP8 and Opus encoders on localhost. The preferred export now uses Mediabunny and WebCodecs at 24 fps. Each frame samples the planned source interval, renders the grade and timed text, then enters the muxer with an explicit timestamp. Web Audio renders the soundtrack separately. The MediaRecorder design remains available when the encoders are unavailable or the creator prioritizes real-time recording. The editor interchange timebase stays at 30 fps. Ordered assembly preserves source order for projects up to 180 seconds.

## Release candidate • 23 December evening

The intent worker serves an immutable local quantized MiniLM model; embeddings rank a bounded bank of explicit editing tools. No user text or clip frames leave the browser. Proposed edits are reviewed before confirmation, while quick commands and undo remain available. Vision and rhythm remain independently useful without the language model. Import processing retains only the planned audio window and supports cancellation at analysis boundaries; failed imports release temporary decoders and leave the prior project unchanged. Restoration validates identifiers, source dimensions, bounds and caption chronology before replacing the plan. User media remains volatile by design; opt-in drafts store metadata only.
