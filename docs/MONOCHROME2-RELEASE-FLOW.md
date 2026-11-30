# Monochrome 2 release flow

## Addresses

| Address | Before the release | From the release (Wed 2 Dec 2026, 9:00 AM Sydney) |
|---|---|---|
| `/` | Monochrome 1 | Monochrome 2: the cinematic and edit once, then Level 0 |
| `/monochrome1` | Monochrome 1 | Monochrome 1 (the "Original game" link in Level 0 goes here) |
| `/monochrome2` | the cinematic as a preview; its Enter button counts down | same as `/` (returning players are moved to `/`) |
| `/monochrome2/play` | the sealed screen, which waits for the release | same as `/` (kept so old invite links work) |

`/backrooms`, `/secretroom`, `/sunnychen` and `/testmonochrome2` are unchanged.

## What a visitor gets after the release

1. **Has not seen it yet:** the cinematic plays with no replay button, then the edit plays with no skip, then Level 0 starts in the same page and the address becomes `/`. An invite's `?join=` code survives the whole trip.
2. **Has seen it:** `/` goes straight to Level 0.
3. **Wants Monochrome 1:** `/monochrome1`, which never forces the intro.

"Seen" is stored in the browser (`localStorage`, key `monochrome2.intro-seen`) only when the edit ends after the release. Closing the tab halfway replays it. Bump `INTRO_VERSION` in `src/monochrome2-seen.js` to make everyone watch a replaced edit again.

If the edit cannot load or start (15 s), the player is let in for that visit only and sees it again next time.

## The home-screen countdown

The Monochrome 1 menu panel is a live `DD : HH : MM : SS` countdown to the release, with the date, and the same moment in the visitor's own time zone (many visitors see Tuesday night). It counts on the **server clock**, so changing a device clock does nothing.

- **At zero, on `/`:** the page opens Monochrome 2 by itself after a random 0-2 s delay (so everyone's reload does not land in the same instant). The cinematic and the edit follow, then Level 0 at `/`.
- **Held back, a Play button instead:** on `/monochrome1`, in a co-op waiting room or the multiplayer screen, or after 3 automatic opens within a minute (a reload-loop guard). A tab that is in the background opens when its player returns.
- **Last minute:** the digits turn pale yellow (colour only, no flashing). Reduced-motion players see no extra animation.
- **No date announced** (server has no release time): the panel says "RELEASE TIME TO BE ANNOUNCED".

## Launch-day safety

- **Server down?** The server clock wins. If it cannot be reached, the release time built into the app is counted down on the device clock and opens 15 s after the time passes. A down API cannot lock everyone out; the cost is that a device with a wrong clock could open it early, and the gate only hides the page anyway.
- **Warming:** in the last 15 minutes, a home screen quietly fetches the cinematic's code and models (never on data-saver or 2G/3G), and while the cinematic plays it fetches Level 0's, so the cuts are instant.
- **Caching:** `vercel.json` caches `/models`, `/audio`, `/images` and `/video` for an hour and serves them stale for a week while refreshing. If you replace a file, give it a new name (for example `monochrome2-edit-v2.mp4`).
- **Backups for the edit:** if it fails, the player is let in for that visit and sees it again next time.

## Rehearse it without waiting for Wednesday

`npm run dev`, then open `http://localhost:5173/?releaseIn=20`. It pretends Monochrome 2 opens in 20 seconds: you get the countdown, the automatic open, the cinematic (and the edit, once you add it), and Level 0 at `/`. Seen-state is cleared each time you start a rehearsal. `?releaseIn=off` ends it. This works only in development builds; production ignores it.

## Launch checklist

1. Add the edit: file in `public/video/`, `src` in `src/monochrome2-edit.js`. Play it through once in `?releaseIn=20`.
2. Run `npm test` and the rehearsal above on a desktop browser and a phone.
3. Upload the ZIP **before Tuesday night Sydney time**, so Vercel has finished deploying.
4. In Vercel, make sure there is no old `MONOCHROME2_RELEASE_AT` environment variable (it overrides the build's time).
5. Open `/api/monochrome2-release`: it should show the release time and the server clock.
6. After the release, to see the first-visit flow again, remove `monochrome2.intro-seen` from the browser's local storage.

## Where to change things

- **Release time:** `src/monochrome2-release-time.js` (`MONOCHROME2_RELEASE_AT`). The `MONOCHROME2_RELEASE_AT` environment variable in Vercel overrides it without a deploy; the server clock decides.
- **The edit:** put the finished video in `public/` (for example `public/video/monochrome2-edit.mp4`) and set `src` in `src/monochrome2-edit.js`. Until then the flow skips straight from the cinematic to Level 0. One file in a ZIP upload must be under 90 MB.
- **Preview before the release:** `PREVIEW_BEFORE_RELEASE` in `src/monochrome-entry.js` (`false` shows the sealed screen at `/monochrome2` instead).
- **The decision table:** `src/monochrome-entry.js` (pure, covered by `tests/monochrome-release-flow.test.js`).

## Not covered

- The server clock is only read when a Monochrome 2 address loads. A player already inside Monochrome 1 at `/` keeps playing; their menu panel flips to "Monochrome 2 is out" and links to `/`.
- Backgrounding the tab during the cinematic lets its clock keep running, so it can be skipped past that way.
- Someone already inside a Monochrome 1 game at `/` is never pulled out; only the menu opens by itself.
- The release gate hides the page, not the shipped code.
