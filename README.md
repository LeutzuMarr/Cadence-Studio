# Cadence Studio

**An AI creative director that turns phone clips and a song into a finished, platform-ready short film — entirely in the browser.**

Built for **ForgeHacks December 2026** by **David Catrina** (solo). Track: Open Innovation.

> Status: in development. The code is being built during the hackathon (Dec 20–27, 2026). This README will be updated as modules ship.

## The problem

Phone galleries are full of short clips, but turning them into a watchable film takes hours: scrubbing through footage, hunting for the best shots, cutting to the beat, choosing transitions, grading, adding captions, and exporting for each platform. Most creators give up on the edit or settle for something flat.

## What Cadence Studio does

Drop in 10–30 phone clips and a song. Cadence Studio understands the music, every shot, a reference video, and your intent; it directs, edits, narrates, captions, color-grades, reframes, and packages the film on-device, with an explainable plan for every decision.

No account. No upload. No paid API keys at runtime. Everything runs locally in the browser.

## Planned modules

1. **Music Intelligence** — BPM, beat/downbeat grid, energy curve, and section map (intro, build, drop/chorus, bridge, outro) in JS.
2. **Clip Intelligence** — sharpness, shake, exposure, motion, duration, plus on-device semantic tags and subject saliency with a small vision model.
3. **Director** — edit planner that selects and orders shots, cuts on beats, follows the energy curve, avoids near-duplicates, and explains every decision.
4. **Story Engine** — detects story beats (hook, setup, rising, climax, resolve), picks a hero shot, and suggests a title and logline.
5. **Style DNA** — analyzes a reference reel or still and produces an editable style recipe (cutting rhythm, transitions, palette, contrast, grain, typography).
6. **AI Copilot** — natural-language editing that calls real planner and renderer tools, with undo/redo and explanations.
7. **Sound & Voice Studio** — voiceover script, local speech synthesis, music ducking, beat-synced SFX, loudness balance.
8. **Caption Studio** — on-device speech recognition, word-timed animated captions, auto-translation (EN/IT/RO), style-driven typography.
9. **AI Colorist** — reference-based cinematic grade with scene consistency and adjustable strength.
10. **Distribution Kit** — 16:9, 9:16, and 1:1 exports with AI reframe, thumbnail options, and ready-to-paste titles, descriptions, and hashtags.
11. **Cadence Link** — export package (edit plan JSON, beat markers, SRT/ASS captions, FCPXML/EDL) and integration scripts for DaVinci Resolve and Adobe Premiere Pro / After Effects.

## Architecture

All modules read and write one shared **edit plan JSON**. That shared representation is what makes the modules work as one product and what powers Cadence Link.

A full `ARCHITECTURE.md` with diagrams will be added once the architecture is finalized.

## How AI is used

- Audio analysis: beat and downbeat detection, energy curve, and section segmentation.
- Vision: shot quality scoring and on-device semantic tagging/saliency with a small pre-trained model (Transformers.js CLIP or similar).
- Planning: an edit planner that optimizes shot order and cut timing against the beat grid and energy curve, with rationale for each decision.
- Language: a tool-using copilot that turns natural-language requests into real timeline edits.
- Speech: local speech recognition (Whisper via Transformers.js) and speech synthesis for captions and voiceover.
- Color: reference-based grade derivation applied consistently across shots.

## How to run

Instructions will be added when the first working build is pushed. The app will also be deployed to Vercel.

## Media credits

All bundled demo media will be CC0 or royalty-free, with credits listed here.

## Team

- David Catrina — solo

## License

License will be added with the code.
