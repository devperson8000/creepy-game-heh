# Monochrome 2 release candidate — integration status

## Release target

`2026-12-02T18:00:00+11:00` — Wednesday 2 December 2026, 6:00 PM Sydney (AEDT).

The countdown display and release constant have both been updated to 6:00 PM. The Vercel project was checked earlier in this session and no `MONOCHROME2_RELEASE_AT` override was listed. Recheck project environment variables before production promotion.

## Integrated sources

- Claude 1 full source ZIP: hazmat pose rig, Bacteria audio cuts, Bacteria-specific jumpscare and vent-ending teaser.
- Claude 2 checkpoint 3: fullscreen final-minute countdown, automatic same-page supply-run start, dialogue/TTS director and its tests.
- Updated user-supplied edit: `MONOCHROME 2.mp4` replaces the old edit at `public/video/monochrome2-edit.mp4` (H.264/AAC, 1920×1080, approx. 115.7 seconds, approx. 8.3 MB).

## Protected `/testlaunch` updates

The protected launch-control page now contains:
- The current player-facing sequence in order.
- A full first-visit release rehearsal with a simulated countdown.
- A shortcut to start the intro immediately.
- A shortcut to mark the intro seen and open actual Level 0 gameplay.
- A shortcut to the existing multiplayer entry menu.
- A shortcut to the protected hazmat rig test lab.
- A shortcut back to Monochrome 1.
- Manual gameplay checks for dialogue, updated edit, monster encounters, downed poses, vent ending and device compatibility.
- An explicit list of known outstanding features, so they are not mistaken for completed work.

The developer controls are behind the existing password-protected `/testlaunch` route. Use the normal Vite build (`npm run build`) to keep this protected route present. Do not use `npm run build:launch` for the testable deployment because that clean build intentionally strips test routes.

## Known outstanding features — not implemented in the supplied ZIPs

1. The 44.2-second supply-run cut at the bottom of the stairs and automatic transition directly into the edit are not implemented. Current flow continues to the cinematic title card; the player selects ENTER LEVEL 0, which starts the edit, then Level 0 gameplay.
2. A dedicated Monochrome 2 basement starting room is not implemented. The existing Monochrome 1 industrial decontamination room is unchanged.
3. The new Monochrome 2 basement multiplayer ready-up gate and one-way noclip wall are not implemented.
4. A new standalone Escape-the-Backrooms-inspired Monochrome 2 home screen is not implemented; the existing Level 0 start/menu remains.
5. The newly selected Bacteria audio clips were selected by waveform/spectrogram analysis, not listening. Human listening approval is still required.
6. Hazmat pose changes were checked by bone plotting but not visually verified in a running browser.

## Validation performed in this environment

- ZIP integrity: all supplied ZIPs opened and extracted successfully.
- Source merge audit: no files from either Claude 1 source ZIP or Claude 2 checkpoint 3 were missing from the merged source tree at the time of the merge audit.
- Updated edit file: verified as H.264/AAC, 1920×1080, approx. 115.7 seconds.
- JavaScript syntax: 352/352 source, API and test files passed `node --check`.
- Targeted Monochrome 2 tests: 82/82 passed across countdown-stage, speech/TTS, intro, Bacteria and rig-test suites.
- Full test suite: attempted but did not complete. It fails on missing Three.js (and the local dependency folders are empty placeholders); the run timed out while the wider test set was still executing.
- Production build: not run successfully; Vite is not installed in the local `node_modules`, and the package registry is unreachable from this environment.
- Browser testing: not performed. The test page should be used on the deployed build after the required dependencies are installed by Vercel.

## Deployment cautions

- Do not treat this candidate as fully launch-ready until the production build passes and the actual browser flow is tested.
- The current combined flow described above is the flow implemented in this candidate; the outstanding features list identifies the requested but still missing parts.
- Do not replace the full repository with a compiled `dist` folder. Deploy source with the normal build so the protected test route remains available.
