# Cadence Studio — release checklist

ForgeHacks deadline from the brief: Sunday 27 December 2026, 18:00 Europe/Rome. Aim for 15:00 to leave submission time.

## What the judge should be able to do

1. Open the public application in current desktop Chrome or Edge (no account). Try the bundled six original clips and 24-second soundtrack. Confirm 120 BPM and a complete timeline.
2. Lock a shot. Switch to Energetic, check the preserved interval, Undo, and try a reversible instruction. For a semantic proposal use “give the shots room to breathe and soften the transitions”. Review the changes, confirm, then Undo.
3. Add a caption, edit a word, and preview the 9:16 crop. Export a small video and the Cadence Link ZIP. Inspect the render and validate the editor package.
4. Open the project title menu, save an edit plan, then restore it against the same source clips. Opt in to local drafts only if desired.

## Technical acceptance gates

- [x] TypeScript/Vite build and pure rhythm/planner/recovery/Link checks on the latest local source.
- [x] Older public demo smoke-checked without login.
- [ ] Latest Playwright browser suite, import cancellation and rendering verified on real Chromium. This executor's browser installation was blocked; previous upgrade test log is not a substitute.
- [ ] Verify and promote latest deploy only after preview passes. Do not replace a stable live build with an untested build.
- [ ] Public GitHub source commit including README, tests, scripts, demo assets, model notices and lockfile. No credentials, real user footage, `.env`, `node_modules`, `.vercel`, local logs or `dist`.
- [ ] Optional native verification on Resolve, Premiere, After Effects. Dry-run/mock support is documented, not native certification.

## Publish source if you need to do it locally

Download the release candidate archive and extract it to a new directory. Clone the **existing** Cadence-Studio repository into a different directory; copy the archive contents (excluding `dist`, `node_modules`, logs, `.git` and temporary files) into the clone, including hidden `.github` and `.gitignore`. Preserve the existing Git history. Configure GitHub credentials using GitHub's normal login flow or GitHub Codespaces, not by sharing credentials in chat.

```sh
git clone https://github.com/LeutzuMarr/Cadence-Studio.git
cd Cadence-Studio
# Copy the extracted release source here, replacing README.md.
npm ci --ignore-scripts
npm run test:unit
npm run build
npx playwright install --with-deps chromium
npm test
git status --short
git add .
git commit -m "Release Cadence Studio for ForgeHacks"
git push origin main
```

The archive includes licensed pretrained models; the 23 MB MiniLM binary is under GitHub's ordinary individual-file limit. `tools/model.mjs` verifies its pinned SHA-256. Do not upload the ZIP instead of the source tree as the sole repository content.

## Submission gates (owner)

- [ ] Upload `Cadence-ForgeHacks.mp4` to YouTube/Vimeo using the visibility accepted by the organizer. Test the link in a logged-out tab. Video duration 1:49, under the 3-minute requirement.
- [ ] In Devpost: project title, Open Innovation, public GitHub URL, live demo, accessible video URL, description from DEVPOST.md, and a screenshot/architecture diagram.
- [ ] Ensure the description reflects **the actually deployed version**; if a feature is only local or unverified, mark that explicitly. Acknowledge AI coding assistance and pretrained models.
- [ ] Review and submit. Confirm Devpost shows submitted status and correct inclusion in the hackathon before the deadline.
