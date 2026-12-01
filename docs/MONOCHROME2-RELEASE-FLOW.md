# Monochrome 2 release flow

## Addresses

| Address | Purpose |
|---|---|
| `/` | Monochrome 1 before release; Monochrome 2 cinematic/edit and then Level 0 from release time |
| `/monochrome1` | Monochrome 1, always |
| `/backrooms` | Direct Backrooms/Level 0 route |
| `/testmonochrome2` | Password-protected Monochrome 2 test gate |
| `/testlaunch` | Password-protected release rehearsal and launch checks |

The standalone `/monochrome2`, `/monochrome2/play`, `/testhalloween`, `/sunnychen` and `/secretroom` paths are retired and must return 404. The hidden Secret Room remains part of gameplay and is entered through its in-world hidden wall; only its standalone URL is removed.

## What a visitor gets after the release

1. **Has not seen it yet:** the cinematic plays with no replay button, then the edit plays with no skip, then Level 0 starts in the same page and the address becomes `/`. Any supported query string on the homepage is preserved when the cinematic and edit hand off to Level 0.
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

## The launch test: `/testlaunch` (password protected)

Open `https://creepy-game-heh.vercel.app/testlaunch` and enter the test password (the same `MONOCHROME2_TEST_PASSWORD` and `MONOCHROME2_TEST_SESSION_SECRET` Vercel variables that protect `/testmonochrome2`). It has three parts.

**1. Rehearse the launch on the real site.** Pick a scenario and it opens the real page a player would use, against a pretend clock that exists only in your browser (45 minutes, then it ends by itself). A small REHEARSAL pill bottom-left shows the pretend clock and lets you exit. Rehearsals keep their own "seen the intro" memory, so launch day is untouched for you. Scenarios: first-time player (healthy), first-time player with the release server down, returning player, someone on `/monochrome1` when it opens. Each card lists what you should see.

**2. Automated checks** (also runnable from a terminal: `node scripts/check-launch-live.mjs https://creepy-game-heh.vercel.app`, exit code 1 if anything fails). They check the release server and time, the clock, every route, the password service, caching of every launch asset, the edit file (served, video/mp4, seekable, streams before it has downloaded, size, cached), the launch logic itself in the deployed code, and the browser you are on (storage, WebGL, audio, H.264, autoplay, the edit loads).

**3. By eye:** a checklist of the things only a person can judge (feel, sound, sync, phones), ticked boxes kept in this browser.

For quick local rehearsal without the password page, `npm run dev` and open `/?releaseIn=20`.

## Launch checklist

1. The edit is `public/video/monochrome2-edit.mp4`. To replace it, overwrite that file with an H.264 + AAC MP4 and remux it so it streams: `ffmpeg -i new.mp4 -c copy -movflags +faststart public/video/monochrome2-edit.mp4`. `npm test` fails if it is missing, not an MP4, not streamable, or over 90 MB.
2. Run `npm test`, then rehearse every scenario on `/testlaunch` on a desktop browser and a phone.
3. Upload the ZIP **before Tuesday night Sydney time**, so Vercel has finished deploying.
4. In Vercel, make sure there is no old `MONOCHROME2_RELEASE_AT` environment variable (it overrides the build's time).
5. After it deploys, open `/testlaunch` and press RUN ALL CHECKS (or run the terminal command): everything should pass and it should say READY.
6. After the release, to see the first-visit flow again, remove `monochrome2.intro-seen` from the browser's local storage.

## Where to change things

- **Release time:** `src/monochrome2-release-time.js` (`MONOCHROME2_RELEASE_AT`). The `MONOCHROME2_RELEASE_AT` environment variable in Vercel overrides it without a deploy; the server clock decides.
- **The edit:** put the finished video in `public/` (for example `public/video/monochrome2-edit.mp4`) and set `src` in `src/monochrome2-edit.js`. Until then the flow skips straight from the cinematic to Level 0. One file in a ZIP upload must be under 90 MB.
- **Public entry routes:** only `/` and `/monochrome1` are handled by the front router. Retired standalone URLs are not supported.
- **The decision table:** `src/monochrome-entry.js` (pure, covered by `tests/monochrome-release-flow.test.js`).

## Not covered

- The server clock is only read when the homepage `/` loads. A player already inside Monochrome 1 at `/` keeps playing; their menu panel flips to "Monochrome 2 is out" and links to `/`.
- Backgrounding the tab during the cinematic lets its clock keep running, so it can be skipped past that way.
- Someone already inside a Monochrome 1 game at `/` is never pulled out; only the menu opens by itself.
- The release gate hides the page, not the shipped code.
