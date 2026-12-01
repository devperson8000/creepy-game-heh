# Monochrome 1 → Monochrome 2 no-clip transition

A code-made animation (not gameplay): the Monochrome 1 hazmat suit walks, slowly and curiously, up to the
no-clip wall, passes through it, and steps out into the Monochrome 2 Level Zero map as the Monochrome 2 hazmat suit,
then stands still.

## Files
| file | what it does |
| --- | --- |
| `index.html`, `scene.js` | page that loads both real suits + the real Level Zero map and renders any frame on demand |
| `timeline.js` | choreography: speed profile, curious head/torso motion, camera orbit (all pure functions of time) |
| `gait.js` | distance-locked, stride-scaled walking with two-bone leg IK (no foot sliding) |
| `glb.js`, `math.js` | dependency-free glTF skeleton/animation reader and matrix maths |
| `level-zero.js`, `level-zero-textures.js` | Level Zero geometry from `src/backrooms-layout.js`; textures use the game's own painters |
| `renderer.js` | small WebGL2 renderer (MSAA, soft shadow, bloom, filmic tone-map) |
| `render.py` | steps the clock frame by frame in headless Chromium and pipes frames to ffmpeg |

Models used: `public/models/hazmat-survivor.glb` (Monochrome 1) and `public/models/backrooms/hazmat.glb` (Monochrome 2).

## How the swap is seamless
Both suits follow the *same* path and gait phase. A clipping plane sits on each face of the (opaque) wall slab:
Monochrome 1 is drawn only in front of the wall's near face, Monochrome 2 only behind its far face, and the slab
itself hides the 30 cm in between. The camera orbits to a pure side-on view exactly while the body crosses, so the
change happens at the wall surface with no pop, fade or overlap.

## Re-rendering
```
python3 scripts/noclip-swap/render.py out.mp4 --w 1920 --h 1080 --fps 60
```
Needs `playwright` (Chromium) and `ffmpeg`. Rendering is software (SwiftShader) and deterministic.
Use `--frames a:b` for a range, `--only-png --png-dir dir --frame-list 10,200,400` for stills.
