# Cadence Studio — an on-device creative director for short films

**Track** • Open Innovation

**Team** • David Catrina, solo

**One-line pitch** • Give Cadence a handful of phone clips and a song. Get an editable cut that follows the beat, shows why each shot was chosen and lets you keep the moments you love.

## The problem

On a school trip, everyone films the view. Back home, someone has to find the steady seconds, decide what belongs at the musical peak and make the result work on different screens. Small businesses and community teams face the same job after every event. I wanted to make that first editorial decision easier while keeping creators in control of their footage.

## What I built

Cadence Studio runs in the browser. Try the included surf film, select the strongest moment, lock it and change the style. The pace changes around that decision. Creators can zoom in, move a cut without changing the film duration, and inspect measured beat alignment and source coverage in a clickable edit review. The same editable plan drives preview, captions, rendering and a handoff for professional editors.

## How it works

The music analyzer estimates beats, downbeats and energy changes. Clip analysis runs a pretrained MobileNet locally. It combines object predictions, visual similarity and an estimate of subject location with sampled measurements of sharpness, exposure, movement and shake. The Director searches possible beat intervals, reserves a strong moment for the musical accent and tries to avoid similar shots in succession. Story rules suggest an arc, title and narration.

Style DNA estimates a reference look and cut density. The color pass applies a shared grade with exposure compensation. Copilot uses a quantized MiniLM sentence-embedding model to map English paraphrases to explicit editing tools, shows proposed changes before applying them and supports undo. Direct commands remain available without model inference, including explicit Romanian and Italian aliases, precise music levels, aspect ratios and combined edits. The sound mixer supports voice synthesis, recorded narration, music ducking and beat effects. Caption Studio can estimate timings or use optional local Whisper speech recognition and M2M100 translation. The distribution tools reframe and export video, covers and post copy.

Cadence Link takes the same plan into an editor package with XML and EDL timelines, markers, timed words, WAV tracks and scripts for Resolve, Premiere and After Effects. Offline validation and mock hosts check the package. Imports in the commercial editors remain to be tested.

## What surprised me

The most useful interaction was a lock. A creator can preserve a moment that matters personally even if the algorithm would choose something sharper. I also found that real-time recording can drop frames under load. A separate WebCodecs export path writes every frame with a timestamp on supported browsers.

## Impact and limits

A creator can audition several cuts and export a draft without sending footage to a remote inference service. The included 24-second example uses six edited takes from Pexels (credits in README) and an original 120 BPM track. The strongest musical accent lands at 16 seconds. This is a reproducible example, not a time-saving benchmark or user study.

Steady 4/4 music works best. Subject tracking, section labels and typography are estimates. Copilot is a bounded semantic intent classifier, not an unrestricted LLM. Optional language models require large first downloads. Long or unsupported phone codecs can require conversion.

## Built during ForgeHacks

I built the web interface, media analyzers, planner, shared plan, renderer, sound and caption workflows, editor adapters, the original score, the classic demo and the surf montage and test suite during the event with AI coding assistance. The vision, speech and translation models are pretrained.

**Built with** • TypeScript, React, Vite, Radix UI, Lucide, TensorFlow.js, MobileNet, MiniLM, Transformers.js, Whisper, M2M100, Flite, Web Audio, Canvas, WebCodecs, Mediabunny, MediaRecorder, fflate, Python, ExtendScript, Playwright and FFmpeg.
