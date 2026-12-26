# Cadence Studio — release checklist

ForgeHacks deadline from the brief: Sunday 27 December 2026, 18:00 Europe/Rome. Aim for 15:00 to leave submission time.

## Surf demo gates · 26 December

- [x] Started with matching main and production b7eec6c. No open PRs at baseline. Verified the preview, both demo imports and the reduced-motion behavior in Chromium.
- [ ] Verify the merged tree and deployment SHA, open the public preview and launch the editor. For existing balloon plans use /?demo=classic. Keep the two demos separate.
- [ ] Test a physical phone and check browser playback before presenting.

## Subtitle track gates · 26 December

- [x] Verified public main df3ad4a and Vercel production at that SHA. Checked PR #8 head 533fd33 and [successful validation](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51895248860). Repeated unit tests, build and the photo browser test before adding subtitles locally.
- [x] Reproduced text appearing across pauses. Verified timing, recovery, local video and the exported Link package. See TESTS.md.
- [ ] GitHub returned 403 on merge and new branch creation. Preserve #8, check for newer work, reconcile the local commits and run CI on the proposed tree. Compare the tested tree with the merge and the deployed SHA. Keep the last working public demo until these checks pass.
- [ ] Freeze risky changes on 27 December. By 15:00 Europe/Rome verify the public alias, demo, playback, Undo, export, recovery and submission checklist. Only present features available on the verified deployment.

## Photo color gates (26 December)

- [x] Started from main df3ad4a with no open PRs. Local build, unit checks, 19 browser tests and two-shot media export passed.
- [ ] Verify PR tree and CI, deployed SHA and public demo. Try a copied image and a file drop on a physical desktop before presentation. Keep Choose photo as the keyboard-accessible fallback.
- [ ] Retain the previous demo and source checkpoints. Freeze risky changes on 27 December. Complete final review by 15:00 Europe/Rome.

## Cut preview gates (26 December)

- [x] Verified no open PRs at baseline, [main a16939a](https://github.com/LeutzuMarr/Cadence-Studio/commit/a16939a0e61fa4c47db8e4e4eff0a9b92331f561), [successful CI](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51667668180) and matching READY production. Public demo showed 120 BPM and 10 shots. Slip changed the source in-point from 3.000 to 2.958 seconds and Undo restored it.
- [x] Passed unit checks, production build and 18 Chromium cases. Reproduced the paused dissolve defect, checked the fix and exported actual VP8/Opus files. See TESTS.md for evidence and limitations.
- [ ] Match the PR tree to the tested files and require green CI. Recheck the base before merge. Verify the merged tree, deployment SHA and public alias. Preview a cut on the live demo and check the playhead returns.
- [ ] On 27 December freeze risky changes. Complete the final public release checks by 15:00 Italy time and confirm owner-only submission steps below.

## Precision timing gates (24 December)

- [x] Verified PR #5 baseline, Git tree, [Actions](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51604687101) and READY production SHA aa45729.
- [x] Unit suite, production build, 16 existing Chromium tests and the additional timing case locally. Decoded five WebM outputs with FFmpeg.
- [ ] Verify the final PR tree and CI, then match the merged tree, deployment SHA and public app. Test Shot → Precision timing on the public alias before relying on it in a demo.
- [ ] Recheck phone footage on the intended device. Native desktop imports and optional remote model downloads still need separate confirmation.

## Shot direction gates (24 December)

- [x] Local Node 24 unit suite, production build and 16 of 16 Chromium cases passed.
- [x] Baseline PR #4 merged at c2552dd. Checked the matching production deployment and successful GitHub Actions run 51572086983.
- [x] Inspect a multi-shot proposal, compare Before and After, confirm, then undo. Check locked targets, shot-level temperature and tint, curve reversal and restoration. Verify a real encoded WebM against three preview frames.
- [ ] For this release, compare the remote branch tree against the locally tested files, check PR CI and verify the merged SHA before production. Verify the public alias and production bundle.
- [ ] On 27 December by 15:00 Europe/Rome, recheck public access, latest commit, build, real-media playback, export and recovery. Confirm remaining owner submission steps. Keep risky feature work frozen that day.

## Creative editing gates (24 December)

- [x] Local build, unit suite, 15 Chromium cases, independent masked render decode and Link validation.
- [x] On the demo, Copilot can propose “Maschează subiectul și zoom in lent; Ton cald”. Inspect Shot → Subject mask and Style → Color grading. Compare while paused. Check the complete shot before relying on an automatic mask.
- [x] PR #4 reached production at c2552dd. The public demo was checked in a browser.

## What the judge should be able to do

1. Open the public application in current desktop Chrome or Edge (no account). Try the bundled six surf clips and 24-second soundtrack. Confirm 120 BPM and a complete timeline.
2. Lock a shot. Switch to Energetic, check the preserved interval, Undo, and try a reversible instruction. For a semantic proposal use “give the shots room to breathe and soften the transitions”. Review the changes, confirm, then Undo.
3. Add a caption, edit a word, and preview the 9:16 crop. Export a small video and the Cadence Link ZIP. Inspect the render and validate the editor package.
4. Open the project title menu, save an edit plan, then restore it against the same source clips. Opt in to local drafts only if desired.

## Import recovery gates (24 December)

- [x] Local 14/14 Chromium, unit and build checks. Two invalid files flagged together before vision model requests. Replacement and deletion preserve valid media and intended order.
- [x] Simulated stalled video request cancelled in Chromium. Keyboard order controls, automated accessibility scan and 375px dialog checked.
- [x] Local 12-take VP8/VP9 assembly checked via downloaded plan. Browser Link archive validated offline, including Resolve dry run.
- [ ] Before merging, verify full regression, remote CI and exact Git tree. Confirm production SHA and repeat import on the public alias after deployment.

## Pro editor refinement gates (24 December)

- [x] New pure checks (80 edit sequences, crop and keyframe geometry, locks and saved attributes), Link consistency and production build.
- [x] Full local Chromium regression 12/12. New Shot inspector checked for keyboard-accessible controls, media-driven preview, drag/ripple/duplicate, Link attributes, loop and draft recovery.
- [x] Extended browser export parity passed; decoded 720×1280 VP8/Opus output verified independently with FFmpeg.
- [x] PR #3 merged. Main c112889 passed [CI](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51483549096) and reached READY on Vercel.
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
