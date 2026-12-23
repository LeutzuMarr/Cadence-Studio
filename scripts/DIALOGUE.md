# Dialogue, subtitles and editor handoff • 23 December

## What to check in the editor

1. Open a film, choose Sound, add a recording and enable narration. Enter its matching transcript. In Captions, time the script. A 20 ms RMS envelope estimates activity, skips leading silence and separates voice runs across substantial pauses. Text length and punctuation divide each run into approximate word intervals. This is a timing estimate, not forced alignment. Use Whisper with clean narration when spoken word boundaries matter.
2. With voice disabled, transcribe a selected shot that contains speech. The merger clips Whisper output to the cut and preserves cues before and after that shot. A silent recording is rejected before the first model download. Translation groups text across gaps shorter than half a second and weights translated words by character count inside original sentence bounds. Review timing and wording with a speaker of the target language.
3. Listen for quiet music beneath speech and its return between sentences. Dialogue passes a 60 Hz one-pole high-pass filter. The music uses one shared normalization gain from the louder stereo channel, with 25 ms lookahead for speech. Soft limiting is sample based. No integrated LUFS or true-peak mastering claim is made.
4. In Cadence Link, use the mixed XML for picture and stereo master or the picture-only XML with a manually placed WAV. Relink the WAV in the package root and the prepared videos in Media. Muted individual tracks are for rebalancing. The normalized music stem includes ducking and fades. The nonlinear master limiter means summing stems need not null against the master.
5. The extra SRT and WebVTT group words by punctuation, pauses, line length and duration. Existing per-word SRT, beat-adjusted SRT, ASS and Adobe timing files remain available.

## Reproduce

Run from the root with Node 24, Python 3 and Playwright Chromium installed. Set CHROMIUM_PATH for a locally supplied Chromium.

~~~sh
CHROMIUM_PATH=/tmp/chromium node scripts/check-dialogue.mjs
CHROMIUM_PATH=/tmp/chromium node src/sound-check.mjs
node scripts/link_fixture.mjs
python3 scripts/validate_link.py /tmp/cadence-link.zip
~~~

Observed on 23 December in the development environment

~~~text
PASS • pause boundaries, beat alignment, shot isolation, pre-download silence detection, stereo normalization, ducked music stem
Audio checks passed
Cadence Link OK • 22 files • 3 cuts • 10 markers • 0 words • 120 frames • Resolve dry run passed
Cadence Link OK • 24 files • 3 cuts • 10 markers • 2 words • 120 frames • Resolve dry run passed
Resolve mock OK • 4 mock audio tracks • 2 subtitle cues
Adobe mocks OK • 10 Premiere markers • 2 AE text layers
~~~

The Link fixture uses synthetic frames and a silent PCM mix. The mock simulates four audio tracks. Desktop import, noisy field recordings, download reliability and translation accuracy require separate checks. Test in a duplicate project.
