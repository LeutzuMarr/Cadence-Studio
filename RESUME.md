# Cadence Studio • Resume here

David Catrina, solo, Open Innovation, ForgeHacks December 2026. Target ready 27 Dec 15:00 Europe/Rome; deadline 18:00 in the brief. Communicate in Romanian. Product and submission are English. Dark minimalist UI, Space Grotesk, Inter, Radix Sand and warm mustard. Client-only architecture, no user media uploads or paid inference keys.

## Surf landing page · 26 December

Started from main b7eec6c, which includes photo color and timed subtitles. The new surf reel and six editor takes are local assets. Use /?demo=classic for balloon projects. Keep both sets of filenames intact. Credits are in README. Verify the newest PR, main and public deployment together before making any change.

## Subtitle track checkpoint · 26 December

Start by checking public main, all open PRs and production. This local branch starts at PR #8 (533fd336551b3b8447e465c3f3593e86a3b96d66), based on main df3ad4a94fe260b0410991808c32627535b7c549. GitHub denied both merge and branch creation. If src/subtitles.ts and tests/subtitles.spec.ts are missing, use Cadence-Studio-Subtitle-Sync-20261226.zip. The source folder contains photo color and subtitles. The companion Git bundle contains only the local changes and requires the exact PR #8 commit. Fetch PR #8 first, inspect the diff and integrate just the missing commits on a fresh branch. Never copy a checkpoint over newer work.

Run the suite again on the resulting tree. Follow RELEASE.md for the 27 December freeze, public verification by 15:00 Italy time and separate owner submission steps.

## Photo color checkpoint (26 December)

Built on verified df3ad4a (PR #7). Check the remote main commit, open PRs and deployment SHA before continuing. The latest local change lets one pasted, dropped or selected raster photo grade an existing film. Use Style → Photo color, compare at mix zero and undo. See TESTS.md for coverage. Keep the 27 December release freeze and manual submission gates in RELEASE.md.

## Cut preview checkpoint (26 December)

Start with public main, open PRs, CI and Vercel. The verified baseline was PR #6 at a16939a0e61fa4c47db8e4e4eff0a9b92331f561. Look for src/transition.ts, tests/dissolve.spec.ts and Director → Cut timing → Preview cut on fix/transition-review-dec26 or a newer main. Preserve subsequent edits. See TESTS.md for the same-source regression, rotation metadata and variable frame rate checks. Use the source archive only if the checkpoint is missing from GitHub.

Keep 27 December for launch verification. By 15:00 Europe/Rome, verify the current alias, commit, media playback, export and recovery, then report submission gates in RELEASE.md. Native hosts and physical phones remain separate checks. No video publication or Devpost submission without explicit approval.

## Precision timing checkpoint (24 December)

Check main, open PRs, Actions and the production SHA first. The starting release was aa457299365f45b3164364d7e3fca75a6192b0f8 from PR #5. Work on feat/precision-timing-dec24 adds Slip and Slide, restores access to the last video frame and interrupts pending export seeks. Check for src/timing.ts and tests/timing.spec.ts before using any backup. Read PROGRESS, README, TESTS and RELEASE. Keep the 27 December feature freeze and 15:00 Europe/Rome launch check. Do not publish video or submit without explicit owner approval.

Next media checks should cover variable frame rates and phone rotation metadata. The new timing controls use seconds on a 24 fps output clock. No native desktop editor or optional transcription certification.

## Shot direction checkpoint (24 December)

Start with public main and open PRs. The verified baseline for this pass was c2552dd, PR #4, [successful Actions run](https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51572086983), Vercel READY. This pass is on feat/shot-direction-dec24. Check its merge and deployment status before using any archive. Preserve newer work.

Read README, PROGRESS, RELEASE, TESTS and DEMO-DAY. The new files direction.ts and motion.ts cover target selection and framing tools. Proof.tsx renders individual proposal frames on a dedicated decoder. MotionPanel.tsx displays the same curve as the renderer. Recheck shot range targeting, film vs shot color, false matches, locks, cut continuity and real footage. Keep desktop host tests distinct from mocks. The existing walkthrough covers the core workflow. Leave video publishing and Devpost to explicit owner authorization. On 27 December freeze risky changes and complete final launch verification by 15:00 Europe/Rome.

## Creative editing checkpoint (24 December)

This batch includes import recovery plus U²-NetP subject masks, color grading, local semantic tools and comparison scopes. The branch is feat/subject-mask-dec24, based on c112889. The earlier connector 403 applied to the integration. The signed-in owner browser permitted branch creation and file uploads. Check the latest main, open PRs, CI and Vercel SHA before continuing. Use the source ZIP only if missing from Git. Read the limitations in README, VISION and LINK. The 125s demo demonstrates the core workflow, not these new tools. Do not publish the video or submit Devpost without explicit permission.
Read README.md, PROGRESS.md, RELEASE.md, TESTS.md and DEMO-DAY.md first. Run `npm ci --ignore-scripts`, `npm run test:unit`, `npm run build`, then `npm test` with Chromium. The public repository includes the local model binaries; no secrets or dependencies. After build, use `npm run preview`. Exclude `dist/` from Git.


## Import recovery checkpoint (24 December)

Earlier local checkpoint. The integration returned HTTP 403. If main lacks this batch, use the Library archive Cadence-Studio-Import-Recovery-20261224.zip. Apply the enclosed patch on a clean branch after checking for new work. Never overlay the source folder onto a newer checkout.

Base verified on main at c1128894b65c98298e4c575cc51b305904b7b948 (PR #3, Actions 51483549096 successful, Vercel production READY). The new batch adds early clip checks, repair in place, accessible order controls, exclusive media roles and cancellation of pending video loads and seeks. See src/importQueue.ts, src/ImportList.tsx and tests/import.spec.ts. The initial check cannot guarantee decoding of every frame. Audio decoding and an individual inference may still finish before cancellation takes effect. Check main, open PRs, CI and Vercel deployment SHA again before continuing. Prioritize a fresh browser pass with varied codecs and verify exports independently. The older submission and native editor gates below still apply.

## Refinement checkpoint

The forgehacks-polish refinement adds timeline zoom, precise adjacent-cut timing, edit review and localized explicit commands. Merged PR #2, main commit 6cde0dbf7a9f821169fe39a8609499d993e2537c; the 102-file source tree matches the tested release. 11/11 local Chromium tests and independent GitHub Actions run 51464764523 passed. Vercel production dpl_9gu8HDhqhhppByL9TGDYgC2TTcwZ is READY at the public URL; current demo, review, roll timing, multilingual commands and Undo smoke-verified. Library has Cadence-ForgeHacks-Polished.mp4 (2:05) and Cadence-ForgeHacks-Submission-Kit.zip with screenshots, captions, architecture and Devpost draft. Prior video retained. **Next: upload video, obtain accessible URL, prepare Devpost, confirm actual submission.**

## Pro editor checkpoint (24 December)

The next refinement adds a Shot inspector, per-shot crop/zoom start/end poses, mirror and color, copy/paste attributes, sequence drag/reorder, ripple delete/duplicate, selected-shot loop, grouped undo and more keyboard shortcuts. `src/shot.ts` owns the pure sequence and framing operations; `src/ShotControls.tsx` owns the controls; shared canvas composition is in media.ts. The unit suite includes 80 seeded sequences. The local full browser regression is 12/12; the final extended case includes drag, locks, canvas, Link manifest, accessibility, responsive widths, draft restore and decoded adjusted frame parity (720×1280 VP8/Opus). Inspect the current main and any open PR before continuing. Make sure release and deployment checks are green before promotion. Prefer further focused improvements (media import reliability, render parity, accessibility, selected-shot tooling, better AI suggestions and efficient long timelines); stop adding risky features on the final day. The prior 125-second video remains accurate for the core workflow but does not demonstrate all the new tools. Do not claim a native NLE/optional ASR test without running one.

## Previous release and submission gates

- Public GitHub: https://github.com/LeutzuMarr/Cadence-Studio — full source was squash-merged on `main`, commit `2218f82889b96e4bd563bfe9093337cb8750a443`, 100 source files verified. Release PR #1: https://github.com/LeutzuMarr/Cadence-Studio/pull/1. This is the previous release, superseded by PR #2 above; the current main branch is the authoritative source.
- Release candidate includes semantic MiniLM, adaptive rhythm, richer vision/grade, dialogue audio and caption tools, autosave, manual split, import cancellation and strict recovery validation. Unit, production build and 10/10 Chromium tests passed: https://github.com/LeutzuMarr/Cadence-Studio/actions/runs/51430944250. Import cancellation was fixed in the modal after the first run exposed a problem. Native commercial-editor tests and optional external ASR/translation models remain separate gates.
- Public production https://cadence-studio-dc.vercel.app is READY from the verified release tree. Live browser smoke test: 120 BPM, 10 shots → lock + Energetic 20 → Undo 10; MiniLM proposed/applied 6 shots → Undo 10. Deployment `dpl_7vK2GduzRZcCC8D87UXkkh8wNQ3N`.
- Library contains original 109 s Cadence-ForgeHacks.mp4 and Cadence-Editable.zip for reassembly. VIDEO.md is narration and shot list; DEVPOST.md submission draft. Demo uses generated original footage and music.
- YouTube/Vimeo upload, public video URL and actual Devpost submission remain gates. Never mark them complete without evidence.

Persist subsequent work in PROGRESS.md and checkpoint the latest source; do not rebuild from the old UI archive. Review model/license notices and native-editor limitations.
