# Monochrome 2 — recordings

Five **actual moving gameplay MP4s** have been recorded from the Three.js game using the repository's Level 0 world and real character/monster models. They are not screenshots, still-image slideshows or generated artwork.

All clips are silent H.264 MP4s at 1280×720 / 30 fps. No jumpscares are included.

| Capture | Duration | Footage |
|---|---:|---|
| 01 — Level 0 exploration | 6.6 s | First-person exploration of the yellow Backrooms |
| 02 — Bacteria chase | 7.0 s | Bacteria GLB using its real chase/run animation |
| 03 — Monochrome chase | 7.3 s | Monochrome pursuing through Level 0 |
| 04 — The lower level | 7.5 s | Lower pit layer with the lower Monochrome |
| 05 — Noclip skin transition | 9.3 s | Original Monochrome character crossing the wall, then switching to the new Monochrome 2 hazmat model |

## Noclip transition

The transition uses the original hazmat survivor model before the wall and `public/models/backrooms/hazmat.glb` after it. Both models are preloaded and aligned to the same transform and animation phase. Their visibility is exchanged in one animation frame while the character crosses the wall, preventing an intermediate wrong-model frame. The camera is framed on the upper body and hands; the legs are outside the shot.

## Editing

Add the music and sound design in your editing software. These recordings are silent so they can be cut to the beat independently.

## Repository status

This folder currently contains the recording index. The five MP4 binaries were successfully captured in the Vercel recording workspace, but the binary transfer into GitHub did not complete, so the MP4 files themselves are **not yet committed here**.
