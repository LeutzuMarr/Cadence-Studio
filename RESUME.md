# Cadence Studio • Resume here

David Catrina, solo, Open Innovation, ForgeHacks December 2026. Target ready 27 Dec 15:00 Europe/Rome; deadline 18:00 in the brief. Communicate in Romanian. Product and submission are English. Dark minimalist UI, Space Grotesk, Inter, Radix Sand and warm mustard. Client-only architecture, no user media uploads or paid inference keys.

Read README.md, PROGRESS.md, RELEASE.md, TESTS.md and DEMO-DAY.md first. Run `npm ci --ignore-scripts`, `npm run test:unit`, `npm run build`, then `npm test` with Chromium. The archive includes the local model binaries; no secrets or dependencies. The included distribution is immediately previewable with `python3 -m http.server 4173 --directory dist`. Exclude `dist/` from Git.

## Current gates

- Live older Vercel release: https://cadence-studio-dc.vercel.app. On 23 Dec evening the anonymous browser demo produced 11 shots at 120 BPM; locking, recutting to 22 shots, undo and playback worked.
- Newer local release candidate includes semantic MiniLM, adaptive rhythm, richer vision/grade, dialogue audio and caption tools, autosave, manual split, import cancellation and strict recovery validation. Build and pure checks passed; rerun browser suite before replacing production.
- Public GitHub repo https://github.com/LeutzuMarr/Cadence-Studio was verified to have README only. David explicitly authorized full source and original demo media publication, but GitHub integration returned 403 creating blobs and branch. A write-enabled GitHub connection or owner push is required. Do not claim code is published without verifying a remote commit.
- Library contains original 109 s Cadence-ForgeHacks.mp4 and Cadence-Editable.zip for reassembly. VIDEO.md is narration and shot list; DEVPOST.md submission draft. Demo uses generated original footage and music.
- YouTube/Vimeo upload, public video URL, confirmed GitHub source and actual Devpost submission remain gates. Never mark them complete without evidence.

Persist subsequent work in PROGRESS.md and checkpoint the latest source; do not rebuild from the old UI archive. Review model/license notices and native-editor limitations.
