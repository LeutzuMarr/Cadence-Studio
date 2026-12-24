# Cadence Studio — release checklist

ForgeHacks deadline from the brief: Sunday 27 December 2026, 18:00 Europe/Rome. Aim for 15:00 to leave submission time.

## What the judge should be able to do

1. Open the public application in current desktop Chrome or Edge (no account). Try the bundled six original clips and 24-second soundtrack. Confirm 120 BPM and a complete timeline.
2. Lock a shot. Switch to Energetic, check the preserved interval, Undo, and try a reversible instruction. For a semantic proposal use “give the shots room to breathe and soften the transitions”. Review the changes, confirm, then Undo.
3. Add a caption, edit a word, and preview the 9:16 crop. Export a small video and the Cadence Link ZIP. Inspect the render and validate the editor package.
4. Open the project title menu, save an edit plan, then restore it against the same source clips. Opt in to local drafts only if desired.

## Pro editor refinement gates (24 December)

- [x] New pure checks (80 edit sequences, crop and keyframe geometry, locks and saved attributes), Link consistency and production build.
- [x] Full local Chromium regression 12/12. New Shot inspector checked for keyboard-accessible controls, media-driven preview, drag/ripple/duplicate, Link attributes, loop and draft recovery.
- [x] Extended browser export parity passed; decoded 720×1280 VP8/Opus output verified independently with FFmpeg.
- [ ] Verify remote PR CI, compare Git tree and promote only the passing release.
- [ ] Verify production alias in browser, including Shot controls, video and actual plan persistence.

## Earlier 24 December refinement gates

- [x] New pure checks, build and targeted Chromium regression passed (timeline zoom, bounded roll edits, review, combined localized commands).
- [x] Full local suite 11/11, independent GitHub Actions [run 51464764523](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51464764523), matching source tree on main and READY production deployment. Public smoke verified the new zoom, roll edit, review and compound commands.
- [x] Current screenshots, architecture diagram and revised 2:05 walkthrough prepared; 720p video and audio decode checked.

## Previous technical acceptance gates

- [x] TypeScript/Vite build and pure rhythm/planner/recovery/Link checks on the latest local source.
- [x] Older public demo smoke-checked without login.
- [x] Latest Playwright browser suite: all 10 tests passed on GitHub Actions, including the import cancellation regression, recovery and video rendering. [Run 51430944250](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51430944250).
- [x] Latest preview built and returned HTTP 200; production deployed from that verified release after all 10 Chromium tests passed. Public smoke test at https://cadence-studio-dc.vercel.app: 120 BPM, 10 shots → lock + Energetic 20 → Undo 10; local MiniLM proposed and applied 6 shots → Undo 10.
- [x] Public GitHub source published on `main` by [PR #1](https://github.com/LeutzuMarr/Cadence-Studio/pull/1), source commit `2218f82889b96e4bd563bfe9093337cb8750a443`. All 100 source-file hashes matched the reviewed release tree. No credentials, real user footage, `.env`, `node_modules`, `.vercel`, local logs or `dist`.
- [ ] Optional native verification on Resolve, Premiere, After Effects. Dry-run/mock support is documented, not native certification.

## Reproduce the release locally (publication already completed)

Clone the public repository and run the checks below. The release tree is already published; no manual source upload or personal access token is required.

```sh
git clone https://github.com/LeutzuMarr/Cadence-Studio.git
cd Cadence-Studio
npm ci --ignore-scripts
npm run test:unit
npm run build
npx playwright install --with-deps chromium
npm test
```

The archive includes licensed pretrained models; the 23 MB MiniLM binary is under GitHub's ordinary individual-file limit. `tools/model.mjs` verifies its pinned SHA-256. Do not upload the ZIP instead of the source tree as the sole repository content.

## Submission gates (owner)

- [ ] Upload `Cadence-ForgeHacks-Polished.mp4` to YouTube/Vimeo using the visibility accepted by the organizer. Test the link in a logged-out tab. Video duration 2:05, under the 3-minute requirement.
- [ ] In Devpost: project title, Open Innovation, public GitHub URL, live demo, accessible video URL, description from DEVPOST.md, and a screenshot/architecture diagram.
- [ ] Ensure the description reflects **the actually deployed version**; if a feature is only local or unverified, mark that explicitly. Acknowledge AI coding assistance and pretrained models.
- [ ] Review and submit. Confirm Devpost shows submitted status and correct inclusion in the hackathon before the deadline.
