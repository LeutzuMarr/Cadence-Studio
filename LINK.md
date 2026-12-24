# Cadence Link

This is an editable **30 fps non-drop rough cut**. Keep the browser render as your reference. The exchange timeline carries source selections and frame-rounded cut boundaries. It does not bake in the browser grade, reframing, grain, title or transitions. Recreate those from `style.json` or use the rendered movie. The ZIP contains filenames, timing, captions, analysis, scripts and any generated WAVs. Source video stays with the creator. Check rights and filenames before sharing the archive.

## Prepare a copy

1. Extract the ZIP into its own folder. Put the original videos in a separate flat directory. For the demo, use the repository's `public/demo` directory. Check `conform.json` for the expected names. When names collide or differ, provide copies named by reel with the original extension, for example `CS000001.webm`.
2. From the extracted folder, run `python3 CadenceResolve.py --dry-run .` to check the plan, source references, frame bounds, edit continuity and markers. This mode needs only Python 3.9+ and does not open Resolve.
3. For an editable picture timeline, install FFmpeg with ProRes support. Run `python3 prepare_media.py "/path/to/originals"`. On Windows use `py -3` in place of `python3`. The script makes silent 30 fps ProRes Proxy MOVs in `Media` with zero start timecode and two tail frames for rounding. Allow room for the larger files. FFmpeg refuses overwrites. Use a fresh extraction if repeating this step. You can skip conversion when placing captions and markers over a finished render.
4. Use a new project or duplicate sequence. Verify the first and last frame, clip offsets and sound against the reference export. All scripts work on local files. Run only code from a trusted copy.

## DaVinci Resolve

Create a 30 fps project at 1280 × 720, 720 × 1280 or 720 × 720 to match the plan. Follow Resolve's installed Developer/Scripting/README.txt for its supported Python version. With Python and Tk installed, copy `CadenceResolve.py` into the user Fusion/Scripts/Utility folder, restart Resolve and choose Workspace → Scripts → Utility → CadenceResolve. Select the extracted folder, not the Media subfolder.

Alternatively, open Workspace → Console, choose Python 3 and run the following with the actual absolute folder. This route does not require Tk.

```python
import sys
sys.path.insert(0, r"/path/to/extracted")
import CadenceResolve
CadenceResolve.build(resolve, r"/path/to/extracted")
```

The script verifies the project rate, creates a new timeline, attempts SRT insertion on the empty timeline, checks the resulting cue bounds, places silent picture on V1, merges coincident markers and imports available WAVs at the sequence start. When a full mix is present, extra stems start muted. Unmute individual stems after muting the mix to avoid doubled audio. Check console messages. Resolve builds differ in subtitle handling. If insertion or timing fails, remove any incorrect subtitle track, import `captions.srt` through the media pool and drag to the sequence start. If a cut fails its frame check, use the EDL or XML instead. A partial timeline can remain in the project.

## Premiere Pro

Import `timeline.xml` as legacy Final Cut Pro 7 interchange XML. Relink the placeholder paths to the normalized MOVs in Media by filename. The CMX 3600 `timeline.edl` is a second picture-only route. Select 30 fps and relink by reel. Place `mix.wav` at sequence start if present. To use the lighter caption workflow, open an existing matching sequence instead.

On Premiere versions with ExtendScript, use the Adobe ExtendScript Debugger in VS Code. Open `CadencePremiere.jsx`, choose the running Premiere host and run the script on the active sequence. Select `cadence.tsv`. Skip marker insertion if XML already brought in the markers. The script imports the SRT into a new bin and calls `createCaptionTrack`. If scripting is unavailable, import the SRT manually and use the XML markers. Premiere captions are ordinary subtitles. Use the After Effects route below for animated type.

## After Effects

Open a matching composition at time zero with your film underneath. Choose File → Scripts → Run Script File → `CadenceAE.jsx` and select `cadence.tsv`. The script adds a marker layer and individual word layers with a short scale entrance. Placement and accent follow the style recipe. Install the matching font or replace missing fonts. Font names are best effort. Use Undo once to remove the group. For Premiere, import the resulting composition using Dynamic Link or render the text over transparency. Do not display both the SRT and the animated overlay.

## Interchange details

- `plan.json` is the editing snapshot. `conform.json` maps reels and source names. Both record and source out points are exclusive. `cuts.csv` lists timecodes and reasons. `markers.csv` includes music events in seconds and frames.
- `words.csv` and `captions.srt` use the browser word timings. `captions-beats.srt` optionally nudges starts to beats within 80 ms when the preceding word and current duration allow it. `captions.ass` uses centisecond karaoke fill for ASS-capable players. Caption files contain no cues if the edit has no words.
- `cadence.tsv` contains percent-encoded strings for Adobe's legacy scripting engine. It requires no JSON plug-in. `social.txt`, `platforms.json` and `how-it-was-made.txt` provide copy for all three formats and an edit summary.

## Verification scope

Offline checks cover generated archives with and without words, XML and EDL frame agreement, Unicode timing sheets, captions, markers, Resolve dry-run validation and JS syntax. The sample exercises frame placement, audio tracks, SRT import, Adobe marker insertion and text animation through mock host objects. FFmpeg converted two bundled WebM clips to 30 fps ProRes in a local test. No Resolve, Premiere or After Effects host was available for an actual import. These are integration scripts, not a signed UXP panel. Verify on the installed host before relying on them for delivery.

From the source repository, run `node scripts/link_fixture.mjs` to build both fixtures, or `python3 scripts/validate_link.py "/path/to/export.zip"` on a real downloaded package. The validator reads data only and runs the repository's own Resolve validation code.

## API references

- [Premiere caption track API](https://ppro-scripting.docsforadobe.dev/sequence/sequence/#sequencecreatecaptiontrack)
- [After Effects layer collections](https://ae-scripting.docsforadobe.dev/layer/layercollection/)
- [Resolve scripting reference mirror](https://github.com/hybridlabor-api/aos/blob/main/mcps/davinci-resolve-mcp/docs/reference/resolve_scripting_api.txt)


## Shot adjustment recipe (24 December)

New packages include `shot-attributes.json` version 1. Each row has the plan shot ID, source clip ID, start/end in seconds, crop mode, normalized start and optional end pose (x/y in 0–1, zoom 1–3), horizontal flip, exposure in EV (-1 to +1) and saturation (0–200%). Missing adjustments are exported as defaults. The validator checks identity and consistency with plan.json. The XML/EDL and mocked Resolve/Adobe imports still carry cuts and markers; they do **not** apply the custom browser crop/keyframes/color automatically. Use the actual browser video output or recreate the recipe in the host. Native compatibility remains unverified.

## Subject masks and color grading

Masked shots include source-time alpha samples in plan.json and shot-attributes.json. Each sample has an at time in seconds and a Base64 alpha field. Decode it to 4,608 bytes for a 96 × 96 row-major map with two 4-bit values per byte, high nibble first. These silhouettes may reveal shapes from the scene. The thresholds, effect, selected region and feather are editable after restoring the plan. style.json also carries the global grade. Use the rendered movie to preserve browser effects. The desktop scripts import cuts and metadata without recreating the segmentation or color pipeline.

## Motion and shot white balance

The edit plan and shot-attributes.json use the same normalized pose data. For an animated shot, let t be the fraction through the shot, clamped to [0, 1]. If framing.curve is [a, b], progress is `3t(1−t)²a + 3t²(1−t)b + t³`. Otherwise progress is t. Interpolate start and end zoom and position using that progress. Manual x and y describe the fraction of available crop travel. The source is then mirrored if flip is enabled. Splitting a move can create a custom pair of controls.

Add the optional shot tone.temperature and tone.tint offsets to the corresponding film grade values. Clamp each sum to [−100, 100]. The offsets default to zero. These controls describe the browser look. XML, EDL and the supplied editor scripts transfer cuts and supporting data. Recreate picture adjustments manually in a host editor or keep the browser render as reference.
